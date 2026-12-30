use keyring::Entry;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, Runtime};

const SERVICE: &str = "vn.flowpost.desktop";
const FB_KEY: &str = "facebook_token";
const FB_PAGE_PREFIX: &str = "fb_page_";

fn entry_for(key: &str) -> Result<Entry, String> {
    Entry::new(SERVICE, key).map_err(|e| e.to_string())
}

/// Ghi vào keyring và xác minh lại bằng một Entry MỚI.
/// Chỉ trả true khi giá trị thật sự đọc được từ store của nền tảng.
/// Lý do: mock store giữ dữ liệu trong chính Entry, nên đọc lại trên
/// cùng Entry luôn "thành công" dù không có persistence.
fn keyring_write_verified(key: &str, value: &str) -> bool {
    let Ok(entry) = entry_for(key) else {
        return false;
    };
    if entry.set_password(value).is_err() {
        return false;
    }
    match entry_for(key).and_then(|fresh| fresh.get_password().map_err(|e| e.to_string())) {
        Ok(read_back) => read_back == value,
        Err(_) => false,
    }
}

// --- File fallback ---

#[cfg(test)]
thread_local! {
    static TEST_FALLBACK_DIR: std::cell::RefCell<Option<PathBuf>> =
        std::cell::RefCell::new(None);
}

fn fallback_path<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    #[cfg(test)]
    if let Some(dir) = TEST_FALLBACK_DIR.with(|d| d.borrow().clone()) {
        return Ok(dir.join("secure-credentials.json"));
    }
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?;
    Ok(dir.join("secure-credentials.json"))
}

#[cfg(test)]
fn fallback_path_for_test(dir: &Path) -> PathBuf {
    dir.join("secure-credentials.json")
}

fn read_fallback_map(path: &Path) -> HashMap<String, String> {
    if !path.exists() {
        return HashMap::new();
    }
    let contents = fs::read_to_string(path).unwrap_or_default();
    serde_json::from_str(&contents).unwrap_or_default()
}

fn write_fallback_map(path: &Path, map: &HashMap<String, String>) -> Result<(), String> {
    if map.is_empty() {
        if path.exists() {
            fs::remove_file(path).map_err(|e| e.to_string())?;
        }
        return Ok(());
    }
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(map).map_err(|e| e.to_string())?;
    // atomic via tmp
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, json).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())
}

fn set_fallback<R: Runtime>(app: &AppHandle<R>, key: &str, value: &str) -> Result<(), String> {
    let path = fallback_path(app)?;
    let mut map = read_fallback_map(&path);
    if value.trim().is_empty() {
        map.remove(key);
    } else {
        map.insert(key.to_string(), value.to_string());
    }
    write_fallback_map(&path, &map)
}

fn get_fallback<R: Runtime>(app: &AppHandle<R>, key: &str) -> Result<Option<String>, String> {
    let path = fallback_path(app)?;
    let map = read_fallback_map(&path);
    Ok(map.get(key).cloned())
}

fn delete_fallback<R: Runtime>(app: &AppHandle<R>, key: &str) -> Result<(), String> {
    set_fallback(app, key, "")
}

fn has_fallback<R: Runtime>(app: &AppHandle<R>, key: &str) -> Result<bool, String> {
    Ok(get_fallback(app, key)?.is_some())
}

// For tests with temp dir
#[cfg(test)]
fn set_fallback_at(dir: &Path, key: &str, value: &str) -> Result<(), String> {
    let path = fallback_path_for_test(dir);
    let mut map = read_fallback_map(&path);
    if value.trim().is_empty() {
        map.remove(key);
    } else {
        map.insert(key.to_string(), value.to_string());
    }
    write_fallback_map(&path, &map)
}
#[cfg(test)]
fn get_fallback_at(dir: &Path, key: &str) -> Result<Option<String>, String> {
    let path = fallback_path_for_test(dir);
    let map = read_fallback_map(&path);
    Ok(map.get(key).cloned())
}

// --- Hybrid keyring + file ---

pub fn set_secret_hybrid<R: Runtime>(app: Option<&AppHandle<R>>, key: &str, value: &str) -> Result<(), String> {
    if value.trim().is_empty() {
        return delete_secret_hybrid(app, key);
    }
    // Keyring là nơi lưu chính, nhưng chỉ khi ghi xong đọc lại được.
    if keyring_write_verified(key, value) {
        if let Some(a) = app {
            let _ = delete_fallback(a, key);
        }
        return Ok(());
    }
    if let Some(a) = app {
        set_fallback(a, key, value)?;
        return Ok(());
    }
    Err("No app handle for fallback and keyring failed".into())
}

/// Giá trị keyring trùng với fallback nghĩa là fallback chỉ còn là bản sao cũ
/// và có thể xóa sau khi đọc thành công từ keyring.
fn should_scrub_fallback(keyring_value: &str, fallback_value: &str) -> bool {
    keyring_value == fallback_value
}

pub fn get_secret_hybrid<R: Runtime>(app: Option<&AppHandle<R>>, key: &str) -> Result<Option<String>, String> {
    // Try keyring first
    match entry_for(key) {
        Ok(entry) => match entry.get_password() {
            Ok(value) => {
                // Lazy migration: fallback trùng giá trị keyring thì xóa,
                // khác giá trị thì giữ nguyên (không ghi đè keyring).
                if let Some(a) = app {
                    if let Ok(Some(fallback_value)) = get_fallback(a, key) {
                        if should_scrub_fallback(&value, &fallback_value) {
                            let _ = delete_fallback(a, key);
                        }
                    }
                }
                Ok(Some(value))
            }
            Err(keyring::Error::NoEntry) => {
                let Some(a) = app else {
                    return Ok(None);
                };
                let Some(value) = get_fallback(a, key)? else {
                    return Ok(None);
                };
                // Fallback còn giá trị: thử migrate sang keyring rồi xóa fallback.
                if keyring_write_verified(key, &value) {
                    let _ = delete_fallback(a, key);
                }
                Ok(Some(value))
            }
            Err(e) => {
                // Platform failure -> try fallback if available, không migrate.
                if let Some(a) = app {
                    if let Ok(v) = get_fallback(a, key) {
                        if v.is_some() {
                            return Ok(v);
                        }
                    }
                }
                Err(e.to_string())
            }
        },
        Err(_) => {
            // Không tạo được Entry (keyring không dùng được) -> fallback.
            if let Some(a) = app {
                return get_fallback(a, key);
            }
            Ok(None)
        }
    }
}

pub fn delete_secret_hybrid<R: Runtime>(app: Option<&AppHandle<R>>, key: &str) -> Result<(), String> {
    let mut keyring_err: Option<String> = None;
    match entry_for(key) {
        Ok(e) => match e.delete_credential() {
            Ok(_) => {}
            Err(keyring::Error::NoEntry) => {}
            Err(e) => keyring_err = Some(e.to_string()),
        },
        Err(e) => keyring_err = Some(e),
    }
    if let Some(a) = app {
        let _ = delete_fallback(a, key);
        // If fallback succeeded, consider delete ok even if keyring had error
        if keyring_err.is_some() {
            // Check fallback still
            return Ok(());
        }
        return Ok(());
    }
    if let Some(err) = keyring_err {
        Err(err)
    } else {
        Ok(())
    }
}

fn has_secret_hybrid<R: Runtime>(app: Option<&AppHandle<R>>, key: &str) -> Result<bool, String> {
    if let Ok(entry) = entry_for(key) {
        match entry.get_password() {
            Ok(_) => return Ok(true),
            Err(keyring::Error::NoEntry) => {}
            Err(_) => {} // fallthrough
        }
    }
    if let Some(a) = app {
        return has_fallback(a, key);
    }
    Ok(false)
}

// For tests that need AppHandle, we will test via fallback_at directly

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CredentialStatus {
    pub has_facebook_token: bool,
}

#[tauri::command]
pub fn set_facebook_token(app: AppHandle, token: String) -> Result<(), String> {
    set_secret_hybrid(Some(&app), FB_KEY, &token)
}

fn cached_pages_path<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    #[cfg(test)]
    if let Some(dir) = TEST_FALLBACK_DIR.with(|d| d.borrow().clone()) {
        return Ok(dir.join("fb-pages-cache.json"));
    }
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?;
    Ok(dir.join("fb-pages-cache.json"))
}

fn read_cached_page_ids(path: &Path) -> Vec<String> {
    if !path.exists() {
        return Vec::new();
    }
    let contents = fs::read_to_string(path).unwrap_or_default();
    serde_json::from_str(&contents).unwrap_or_default()
}

fn write_cached_page_ids(path: &Path, ids: &[String]) -> Result<(), String> {
    if ids.is_empty() {
        if path.exists() {
            fs::remove_file(path).map_err(|e| e.to_string())?;
        }
        return Ok(());
    }
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(ids).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, json).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())
}

/// Ghi lại danh sách Page ID (chỉ chứa ID số, KHÔNG chứa token) để khi xóa
/// Facebook Token có thể dọn sạch toàn bộ `fb_page_{id}` đã cache.
pub fn record_cached_page_ids<R: Runtime>(app: &AppHandle<R>, page_ids: &[String]) {
    let Ok(path) = cached_pages_path(app) else {
        return;
    };
    let mut existing = read_cached_page_ids(&path);
    let mut changed = false;
    for raw in page_ids {
        let id = raw.trim();
        if !id.is_empty() && !existing.iter().any(|x| x == id) {
            existing.push(id.to_string());
            changed = true;
        }
    }
    if changed {
        let _ = write_cached_page_ids(&path, &existing);
    }
}

/// Xóa toàn bộ Page Token `fb_page_{id}` đã cache trong keyring và file fallback.
pub fn clear_cached_page_tokens<R: Runtime>(app: &AppHandle<R>) {
    if let Ok(path) = cached_pages_path(app) {
        for id in read_cached_page_ids(&path) {
            let key = format!("{}{}", FB_PAGE_PREFIX, id);
            let _ = delete_secret_hybrid(Some(app), &key);
        }
        let _ = write_cached_page_ids(&path, &[]);
    }
    if let Ok(fb_path) = fallback_path(app) {
        if fb_path.exists() {
            let mut map = read_fallback_map(&fb_path);
            let page_keys: Vec<String> = map
                .keys()
                .filter(|k| k.starts_with(FB_PAGE_PREFIX))
                .cloned()
                .collect();
            if !page_keys.is_empty() {
                for key in &page_keys {
                    let _ = delete_secret_hybrid(Some(app), key);
                    map.remove(key);
                }
                let _ = write_fallback_map(&fb_path, &map);
            }
        }
    }
}

#[tauri::command]
pub fn delete_facebook_token(app: AppHandle) -> Result<(), String> {
    clear_cached_page_tokens(&app);
    delete_secret_hybrid(Some(&app), FB_KEY)
}

#[tauri::command]
pub fn credential_status(app: AppHandle) -> Result<CredentialStatus, String> {
    Ok(CredentialStatus {
        has_facebook_token: has_secret_hybrid(Some(&app), FB_KEY)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn unique_temp_dir(prefix: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("{}_{}_{}", prefix, std::process::id(), nanos));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn test_fallback_set_get_delete() {
        let dir = unique_temp_dir("flowpost_sec_fallback");
        let key = "test_fb_fallback";
        assert_eq!(get_fallback_at(&dir, key).unwrap(), None);
        set_fallback_at(&dir, key, "fb_test_123").unwrap();
        assert_eq!(get_fallback_at(&dir, key).unwrap(), Some("fb_test_123".into()));
        set_fallback_at(&dir, key, "fb_test_456").unwrap();
        assert_eq!(get_fallback_at(&dir, key).unwrap(), Some("fb_test_456".into()));
        set_fallback_at(&dir, key, "").unwrap();
        assert_eq!(get_fallback_at(&dir, key).unwrap(), None);
        // Delete non-existent should be ok
        set_fallback_at(&dir, key, "").unwrap();
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn test_fallback_overwrite_and_persistence() {
        let dir = unique_temp_dir("flowpost_sec_overwrite");
        let key = "overwrite_key";
        set_fallback_at(&dir, key, "first").unwrap();
        assert_eq!(get_fallback_at(&dir, key).unwrap(), Some("first".into()));
        set_fallback_at(&dir, key, "second").unwrap();
        assert_eq!(get_fallback_at(&dir, key).unwrap(), Some("second".into()));
        // Verify file exists and is JSON
        let path = fallback_path_for_test(&dir);
        assert!(path.exists());
        let contents = std::fs::read_to_string(&path).unwrap();
        let map: HashMap<String, String> = serde_json::from_str(&contents).unwrap();
        assert_eq!(map.get(key).unwrap(), "second");
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn test_fallback_atomic_no_tmp_leak() {
        let dir = unique_temp_dir("flowpost_sec_atomic");
        let key = "atomic_key";
        set_fallback_at(&dir, key, "value1").unwrap();
        let tmp = fallback_path_for_test(&dir).with_extension("json.tmp");
        assert!(!tmp.exists(), "tmp should be cleaned");
        set_fallback_at(&dir, key, "value2").unwrap();
        assert!(!tmp.exists());
        assert_eq!(get_fallback_at(&dir, key).unwrap(), Some("value2".into()));
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn test_delete_cleans_via_fallback() {
        let dir = unique_temp_dir("flowpost_sec_delete");
        let key = "delete_key";
        set_fallback_at(&dir, key, "temp_value").unwrap();
        assert_eq!(get_fallback_at(&dir, key).unwrap(), Some("temp_value".into()));
        set_fallback_at(&dir, key, "").unwrap();
        assert_eq!(get_fallback_at(&dir, key).unwrap(), None);
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn test_hybrid_with_real_app_fallback() {
        // This test mimics hybrid behavior without AppHandle by using fallback_at directly
        // It ensures that even if keyring is broken, fallback provides persistence across "entries"
        let dir = unique_temp_dir("flowpost_hybrid");
        let fb_key = "facebook_token";
        let ai_provider_key = "ai_provider_custom-provider_key";
        // Simulate set via hybrid with no keyring (fallback only)
        set_fallback_at(&dir, fb_key, "fb_secret").unwrap();
        set_fallback_at(&dir, ai_provider_key, "ai_provider_secret").unwrap();
        assert_eq!(get_fallback_at(&dir, fb_key).unwrap(), Some("fb_secret".into()));
        assert_eq!(get_fallback_at(&dir, ai_provider_key).unwrap(), Some("ai_provider_secret".into()));
        // Delete one
        set_fallback_at(&dir, fb_key, "").unwrap();
        assert_eq!(get_fallback_at(&dir, fb_key).unwrap(), None);
        assert_eq!(get_fallback_at(&dir, ai_provider_key).unwrap(), Some("ai_provider_secret".into()));
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn test_set_secret_hybrid_persists_across_entries() {
        let dir = unique_temp_dir("flowpost_hybrid_persist");
        TEST_FALLBACK_DIR.with(|d| *d.borrow_mut() = Some(dir.clone()));
        let app = tauri::test::mock_app();
        let handle = app.handle().clone();
        let key = format!("__test_hybrid_persist_{}", uuid::Uuid::new_v4());
        assert_eq!(get_secret_hybrid(Some(&handle), &key).unwrap(), None);
        set_secret_hybrid(Some(&handle), &key, "persist_probe_12345").unwrap();
        assert_eq!(
            get_secret_hybrid(Some(&handle), &key).unwrap(),
            Some("persist_probe_12345".to_string())
        );
        delete_secret_hybrid(Some(&handle), &key).unwrap();
        assert_eq!(get_secret_hybrid(Some(&handle), &key).unwrap(), None);
        let _ = std::fs::remove_dir_all(&dir);
        TEST_FALLBACK_DIR.with(|d| *d.borrow_mut() = None);
    }

    #[test]
    fn test_get_secret_hybrid_migration_keeps_value() {
        let dir = unique_temp_dir("flowpost_hybrid_migrate");
        TEST_FALLBACK_DIR.with(|d| *d.borrow_mut() = Some(dir.clone()));
        let app = tauri::test::mock_app();
        let handle = app.handle().clone();
        let key = format!("__test_hybrid_migrate_{}", uuid::Uuid::new_v4());
        let _ = delete_secret_hybrid(Some(&handle), &key);
        set_fallback_at(&dir, &key, "migrate_probe_67890").unwrap();
        assert_eq!(
            get_secret_hybrid(Some(&handle), &key).unwrap(),
            Some("migrate_probe_67890".to_string())
        );
        assert_eq!(
            get_secret_hybrid(Some(&handle), &key).unwrap(),
            Some("migrate_probe_67890".to_string())
        );
        let _ = delete_secret_hybrid(Some(&handle), &key);
        set_fallback_at(&dir, &key, "").unwrap();
        let _ = std::fs::remove_dir_all(&dir);
        TEST_FALLBACK_DIR.with(|d| *d.borrow_mut() = None);
    }

    #[test]
    fn test_should_scrub_fallback_when_values_match() {
        assert!(should_scrub_fallback("same-secret", "same-secret"));
        assert!(should_scrub_fallback("", ""));
    }

    #[test]
    fn test_should_not_scrub_fallback_when_values_differ() {
        assert!(!should_scrub_fallback("keyring-value", "fallback-value"));
        assert!(!should_scrub_fallback("keyring-value", ""));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_windows_keyring_stores_without_plaintext_fallback() {
        let dir = unique_temp_dir("flowpost_win_keyring_no_fallback");
        TEST_FALLBACK_DIR.with(|d| *d.borrow_mut() = Some(dir.clone()));
        let app = tauri::test::mock_app();
        let handle = app.handle().clone();
        let key = format!("__test_win_keyring_{}", uuid::Uuid::new_v4());

        set_secret_hybrid(Some(&handle), &key, "win_secret_abc").unwrap();
        assert_eq!(
            get_secret_hybrid(Some(&handle), &key).unwrap(),
            Some("win_secret_abc".to_string())
        );
        assert_eq!(
            get_fallback_at(&dir, &key).unwrap(),
            None,
            "Windows Credential Manager must hold the secret without plaintext fallback"
        );
        assert!(
            !fallback_path_for_test(&dir).exists(),
            "plaintext fallback file should not be created when Windows keyring succeeds"
        );

        delete_secret_hybrid(Some(&handle), &key).unwrap();
        assert_eq!(get_secret_hybrid(Some(&handle), &key).unwrap(), None);
        let _ = std::fs::remove_dir_all(&dir);
        TEST_FALLBACK_DIR.with(|d| *d.borrow_mut() = None);
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_windows_keyring_migrates_and_removes_fallback() {
        let dir = unique_temp_dir("flowpost_win_keyring_migrate");
        TEST_FALLBACK_DIR.with(|d| *d.borrow_mut() = Some(dir.clone()));
        let app = tauri::test::mock_app();
        let handle = app.handle().clone();
        let key = format!("__test_win_migrate_{}", uuid::Uuid::new_v4());
        let _ = delete_secret_hybrid(Some(&handle), &key);

        set_fallback_at(&dir, &key, "legacy_plaintext_secret").unwrap();
        assert!(fallback_path_for_test(&dir).exists());

        assert_eq!(
            get_secret_hybrid(Some(&handle), &key).unwrap(),
            Some("legacy_plaintext_secret".to_string())
        );
        assert_eq!(
            get_fallback_at(&dir, &key).unwrap(),
            None,
            "migrated key should be scrubbed from plaintext fallback"
        );
        assert!(
            !fallback_path_for_test(&dir).exists(),
            "empty fallback file should be deleted after last key migrates"
        );
        assert_eq!(
            get_secret_hybrid(Some(&handle), &key).unwrap(),
            Some("legacy_plaintext_secret".to_string())
        );

        delete_secret_hybrid(Some(&handle), &key).unwrap();
        let _ = std::fs::remove_dir_all(&dir);
        TEST_FALLBACK_DIR.with(|d| *d.borrow_mut() = None);
    }

    #[test]
    fn test_clear_cached_page_tokens_removes_all_page_keys_and_index() {
        let dir = unique_temp_dir("flowpost_clear_page_tokens");
        TEST_FALLBACK_DIR.with(|d| *d.borrow_mut() = Some(dir.clone()));
        let app = tauri::test::mock_app();
        let handle = app.handle().clone();
        let p1 = format!("9991{}", std::process::id());
        let p2 = format!("9992{}", std::process::id());
        let k1 = format!("{}{}", FB_PAGE_PREFIX, p1);
        let k2 = format!("{}{}", FB_PAGE_PREFIX, p2);

        set_secret_hybrid(Some(&handle), &k1, "page_tok_1").unwrap();
        set_secret_hybrid(Some(&handle), &k2, "page_tok_2").unwrap();
        record_cached_page_ids(&handle, &[p1.clone(), p2.clone()]);
        assert!(dir.join("fb-pages-cache.json").exists());

        clear_cached_page_tokens(&handle);

        assert_eq!(get_secret_hybrid(Some(&handle), &k1).unwrap(), None);
        assert_eq!(get_secret_hybrid(Some(&handle), &k2).unwrap(), None);
        assert!(!dir.join("fb-pages-cache.json").exists());

        let _ = std::fs::remove_dir_all(&dir);
        TEST_FALLBACK_DIR.with(|d| *d.borrow_mut() = None);
    }
}
