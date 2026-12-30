import { test, expect } from '@playwright/test';
import { invoke, isTauri } from './helpers/tauri';
import { ensureProvider } from './helpers/provider';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:20128/v1';

const mockImplCode = `
window.__TAURI_MOCK__ = true;
window.__TAURI_INTERNALS__ = { invoke: (cmd, args) => window.__TAURI_MOCK_IMPL__(cmd, args), convertFileSrc: (p) => 'asset://localhost/' + encodeURIComponent(p) };
window.__PROVIDERS__ = {
  p1: { id: 'p1', displayName: 'P1', baseUrl: ${JSON.stringify(BASE_URL)}, protocol: 'openai-completions', models: ['aihorde/2DN', 'text-model', 'img-2'], defaultModel: 'text-model', defaultImageModel: 'img-model', hasApiKey: true },
  p2: { id: 'p2', displayName: 'P2 Image', baseUrl: ${JSON.stringify(BASE_URL)}, protocol: 'openai-completions', models: ['text-model-2', 'text-model-3'], defaultModel: 'text-model-2', defaultImageModel: 'img-2-model', hasApiKey: true },
};
window.__ACTIVE_ID__ = 'p1';
window.__UPDATE_CALLS__ = [];
window.__IMAGE_CONFIG__ = { providerId: 'p1', model: 'img-model', saveDir: '', styleId: 'cinematic', size: '1024x1024' };
window.__ACTIVE_CALLS__ = [];
window.__GRAPH_CALLS__ = [];
window.__LOCAL_CALLS__ = [];
window.__GEN_CALLS__ = 0;
window.__IMG_CALLS__ = 0;
window.__TAURI_MOCK_IMPL__ = async (cmd, args) => {
  if (cmd === 'generate_content') {
    window.__GEN_CALLS__ = (window.__GEN_CALLS__ || 0) + 1;
    const payload = args?.payload;
    window.__LAST_GENERATE_PAYLOAD__ = payload ?? null;
    if (!payload?.prompt || !payload.prompt.trim()) {
      throw new Error('Vui lòng nhập prompt');
    }
    return {
      title: 'Tiêu đề từ AI',
      body: 'Nội dung được tạo bởi mock',
      isMock: false,
      prompt: payload.prompt,
      style: payload.style,
      styleContent: payload?.styleContent ?? null,
    };
  }
  if (cmd === 'list_styles') {
    return [
      {
        id: 's1',
        name: 'Viral',
        content: 'Viết nội dung ngắn gọn, hấp dẫn cho mạng xã hội.',
        builtin: true,
      },
    ];
  }
  if (cmd === 'list_topics') {
    return [];
  }
  if (cmd === 'update_provider') {
    const id = args?.id;
    const payload = args?.payload ?? null;
    window.__UPDATE_CALLS__.push({ id, payload });
    const target = window.__PROVIDERS__[id];
    if (target) {
      Object.assign(target, payload || {});
      return { ...target };
    }
    return {
      id: id || 'custom-provider',
      displayName: 'Custom provider',
      baseUrl: window.__PROVIDERS__.p1.baseUrl,
      protocol: 'openai-completions',
      models: ['xoay-vong-worker-web-128k'],
      hasApiKey: true,
    };
  }
  if (cmd === 'get_active_provider') {
    return { ...window.__PROVIDERS__[window.__ACTIVE_ID__] };
  }
  if (cmd === 'list_image_styles') {
    return [
      { id: 'cinematic', name: 'Điện ảnh', content: 'Ánh sáng điện ảnh, không có chữ.', builtin: true },
      { id: 'minimal', name: 'Tối giản', content: 'Nền tối giản, không có chữ.', builtin: true },
      { id: 'illustration', name: 'Minh hoạ phẳng', content: 'Minh hoạ phẳng, không có chữ.', builtin: true },
    ];
  }
  if (cmd === 'get_image_config') {
    return { ...window.__IMAGE_CONFIG__ };
  }
  if (cmd === 'set_image_config') {
    window.__LAST_IMAGE_CONFIG__ = args?.config ?? null;
    window.__IMAGE_CONFIG__ = { ...window.__IMAGE_CONFIG__, ...(args?.config || {}) };
    return { ...window.__IMAGE_CONFIG__ };
  }
  if (cmd === 'pick_image_folder') return 'C:\\\\tmp\\\\flowpost';
  if (cmd === 'generate_image') {
    window.__IMG_CALLS__ = (window.__IMG_CALLS__ || 0) + 1;
    window.__LAST_IMAGE_PAYLOAD__ = args?.payload ?? null;
    if (window.__FAIL_IMAGE__) throw new Error('AI tạo ảnh đang gặp sự cố, vui lòng thử lại.');
    const p = args?.payload ?? {};
    if (!String(p.title || '').trim() && !String(p.body || '').trim()) throw new Error('Chưa có nội dung bài viết để tạo ảnh.');
    return {
      mediaId: 'img-1', path: 'C:\\\\tmp\\\\flowpost.png', name: 'AI.png', extension: 'png', size: 1234,
      model: p.model || 'img-model', styleId: p.styleId || 'cinematic', savedCopyPath: null,
    };
  }
  if (cmd === 'list_media') return [];
  if (cmd === 'media_location') return 'C:\\\\Users\\\\Demo\\\\AppData\\\\Roaming\\\\vn.flowpost.desktop\\\\media';
  if (cmd === 'list_providers') {
    return Object.values(window.__PROVIDERS__).map(p => ({ ...p }));
  }
  if (cmd === 'set_active_provider') {
    window.__ACTIVE_ID__ = args?.id || 'p1';
    window.__ACTIVE_CALLS__.push(window.__ACTIVE_ID__);
    return { ...window.__PROVIDERS__[window.__ACTIVE_ID__] };
  }
  if (cmd === 'credential_status') return { hasFacebookToken: false, hasAiProviderKey: true };
  if (cmd === 'get_scheduler_config') return { selectedPageId: '' };
  if (cmd === 'list_content') { window.__LOCAL_CALLS__.push(cmd); return []; }
  if (cmd === 'list_schedule') { window.__LOCAL_CALLS__.push(cmd); return []; }
  if (cmd === 'list_facebook_pages') {
    window.__GRAPH_CALLS__.push(cmd);
    return [{ id: 'page-1', name: 'Sống Tích Cực' }];
  }
  if (cmd === 'list_page_posts') {
    window.__GRAPH_CALLS__.push(cmd);
    return { data: [
      { id: 'page-1_1', message: 'Bài viết 1', created_time: '2026-10-20T08:00:00+0000', full_picture: 'https://example.test/1.jpg' },
      { id: 'page-1_2', message: 'Bài viết 2', created_time: '2026-10-19T08:00:00+0000' },
      { id: 'page-1_3', message: 'Bài viết 3', created_time: '2026-10-18T08:00:00+0000' },
    ]};
  }
  if (cmd === 'get_post_insights') {
    window.__GRAPH_CALLS__.push(cmd);
    return { data: [
      { name: 'post_impressions', values: [{ value: 100 }] },
      { name: 'post_impressions_unique', values: [{ value: 50 }] },
      { name: 'post_engaged_users', values: [{ value: 3 }] },
      { name: 'post_clicks', values: [{ value: 2 }] },
      { name: 'post_reactions_by_type_total', values: [{ value: { like: 4, love: 1 } }] },
      { name: 'post_video_views', values: [{ value: 0 }] },
    ]};
  }
  throw new Error('Unknown mock command: ' + cmd);
};
`;

test.describe('AI generate_content E2E (real server)', () => {
  test.skip(
    (!process.env.E2E_API_KEY && !process.env.CI && process.env.E2E_MOCK !== 'true'),
    'E2E_API_KEY not set, skipping'
  );

  test.beforeEach(async ({ page }) => {
    if (process.env.E2E_MOCK === 'true') {
      await page.addInitScript(mockImplCode);
    }
    await page.goto('/');
    const tauri = await isTauri(page);
    if (!tauri) test.skip(true, 'Not in Tauri window');
    await ensureProvider(page);
  });

  test('generate_content with real provider returns title/body', async ({ page }) => {
    const payload = {
      prompt: 'Bí quyết năng lượng buổi sáng cho dân văn phòng',
      style: 'Viral',
      customStyle: null,
    };
    const res: any = await invoke(page, 'generate_content', { payload });
    expect(res.title).toBeTruthy();
    expect(res.body).toBeTruthy();
    expect(res.isMock).toBe(false);
    expect(res.prompt).toBe(payload.prompt);
    expect(res.style).toBe(payload.style);
  });

  test('AI Content uses provider default model unless a model is chosen', async ({ page }) => {
    await page.getByRole('button', { name: 'AI Content', exact: true }).click();

    const modelInput = page.getByRole('combobox', { name: 'Model', exact: true });
    await expect(modelInput).toHaveAttribute('placeholder', 'Mặc định: text-model');

    await page
      .getByPlaceholder('VD: Bí quyết năng lượng buổi sáng cho dân văn phòng...')
      .fill('Bí quyết năng lượng buổi sáng cho dân văn phòng');
    await page.getByRole('button', { name: 'Tạo nội dung', exact: true }).click();
    await expect(page.getByText('Đã tạo nội dung')).toBeVisible();

    const firstPayload: any = await page.evaluate(
      () => (window as any).__LAST_GENERATE_PAYLOAD__
    );
    expect(firstPayload).toBeTruthy();
    expect(Object.prototype.hasOwnProperty.call(firstPayload, 'model')).toBe(false);

    await modelInput.fill('my-text-model');
    await page.getByRole('button', { name: 'Tạo nội dung', exact: true }).click();
    await expect
      .poll(() =>
        page.evaluate(() => (window as any).__LAST_GENERATE_PAYLOAD__?.model)
      )
      .toBe('my-text-model');
  });

  test('generate_content should fail without prompt', async ({ page }) => {
    try {
      await invoke(page, 'generate_content', {
        payload: { prompt: '   ', style: 'Viral', customStyle: null },
      });
      throw new Error('should have failed');
    } catch (e) {
      expect(String(e)).toContain('prompt');
    }
  });

  test('AI Content generates an image when the checkbox is enabled', async ({ page }) => {
    await page.getByRole('button', { name: 'Cài đặt', exact: true }).click();
    await page.getByRole('button', { name: 'Model AI', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Model tạo ảnh' })).toBeVisible();
    await page.getByLabel('Model tạo ảnh', { exact: true }).selectOption('img-2');
    await expect.poll(() => page.evaluate(() => (window as any).__LAST_IMAGE_CONFIG__?.model)).toBe('img-2');
    await page.getByRole('button', { name: 'AI Content', exact: true }).click();
    await page.getByLabel('Tạo ảnh minh hoạ bằng AI').check();
    await page.getByPlaceholder('VD: Bí quyết năng lượng buổi sáng cho dân văn phòng...').fill('Bí quyết năng lượng buổi sáng');
    await page.getByRole('button', { name: 'Tạo nội dung + Ảnh AI', exact: true }).click();
    await expect(page.getByText('Đã tạo ảnh minh hoạ')).toBeVisible();
    const imgPayload: any = await page.evaluate(() => (window as any).__LAST_IMAGE_PAYLOAD__);
    expect(imgPayload).toBeTruthy();
    expect(imgPayload.title).toBeTruthy();
    expect(imgPayload.body).toBeTruthy();
    expect(imgPayload.styleId).toBe('cinematic');
    expect(imgPayload.model).toBe('img-2');
    await expect(page.getByText('Đã gắn vào bài viết')).toBeVisible();
    await expect(page.getByText('Gắn media (1)')).toBeVisible();
  });

  test('splits AI Content into compose and image columns and merges the buttons', async ({ page }) => {
    await page.getByRole('button', { name: 'AI Content', exact: true }).click();

    await expect(page.locator('.ai-grid')).toHaveCount(1);
    await expect(page.locator('.ai-compose')).toHaveCount(1);
    await expect(page.locator('.ai-image-col')).toHaveCount(1);

    const composeBox = await page.locator('.ai-compose').boundingBox();
    const imageBox = await page.locator('.ai-image-col').boundingBox();
    expect(composeBox).toBeTruthy();
    expect(imageBox).toBeTruthy();
    expect(composeBox!.x).toBeLessThan(imageBox!.x);
    expect(Math.abs(composeBox!.y - imageBox!.y)).toBeLessThanOrEqual(4);

    const checkbox = page.getByLabel('Tạo ảnh minh hoạ bằng AI');
    await expect(checkbox).toBeVisible();
    await expect(checkbox).toBeEnabled();

    await page
      .getByPlaceholder('VD: Bí quyết năng lượng buổi sáng cho dân văn phòng...')
      .fill('Bí quyết năng lượng buổi sáng');

    const plainButton = page.getByRole('button', { name: 'Tạo nội dung', exact: true });
    await expect(plainButton).toBeVisible();
    await expect(plainButton).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Tạo nội dung + Ảnh AI', exact: true })).toHaveCount(0);

    await checkbox.check();
    const mergedButton = page.getByRole('button', { name: 'Tạo nội dung + Ảnh AI', exact: true });
    await expect(mergedButton).toBeVisible();
    await expect(mergedButton).toBeEnabled();
    await expect(mergedButton).toHaveText('Tạo nội dung + Ảnh AI');

    await checkbox.uncheck();
    await expect(page.getByRole('button', { name: 'Tạo nội dung', exact: true })).toBeVisible();

    await checkbox.check();
    await expect(page.getByRole('button', { name: 'Tạo nội dung + Ảnh AI', exact: true })).toBeVisible();

    const manualImageButton = page.getByRole('button', { name: 'Tạo ảnh', exact: true });
    await expect(manualImageButton).toHaveCount(1);

    const genCallsBefore = await page.evaluate(() => (window as any).__GEN_CALLS__ || 0);
    const imgCallsBefore = await page.evaluate(() => (window as any).__IMG_CALLS__ || 0);

    await page.getByRole('button', { name: 'Tạo nội dung + Ảnh AI', exact: true }).click();

    await expect(page.getByText('Đã tạo ảnh minh hoạ')).toBeVisible();
    await expect(page.getByText('Đã gắn vào bài viết')).toBeVisible();
    await expect(page.getByText('Gắn media (1)')).toBeVisible();

    await expect.poll(() => page.evaluate(() => (window as any).__GEN_CALLS__)).toBe(genCallsBefore + 1);
    await expect.poll(() => page.evaluate(() => (window as any).__IMG_CALLS__)).toBe(imgCallsBefore + 1);
    await expect(manualImageButton).toHaveCount(1);
    expect(await page.evaluate(() => (window as any).__GEN_CALLS__)).toBe(genCallsBefore + 1);
    expect(await page.evaluate(() => (window as any).__IMG_CALLS__)).toBe(imgCallsBefore + 1);
  });

  test('Settings has 3 tabs and separate content/image models', async ({ page }) => {
    await page.getByRole('button', { name: 'Cài đặt', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Kết nối', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cài đặt Provider', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Model AI', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Kết nối Facebook' })).toBeVisible();

    await page.getByRole('button', { name: 'Cài đặt Provider', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Cài đặt Provider' })).toBeVisible();
    await expect(page.getByText('Model mặc định để viết')).toHaveCount(0);
    await expect(page.getByText('Model mặc định để tạo ảnh')).toHaveCount(0);

    await page.getByRole('button', { name: 'Model AI', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Model viết content' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Model tạo ảnh' })).toBeVisible();

    await expect(page.getByLabel('Provider tạo ảnh')).toHaveValue('p1');
    await page.getByLabel('Provider tạo ảnh').selectOption('p2');
    await expect.poll(() => page.evaluate(() => (window as any).__LAST_IMAGE_CONFIG__?.providerId)).toBe('p2');
    const savedConfig: any = await page.evaluate(() => (window as any).__LAST_IMAGE_CONFIG__);
    expect(savedConfig.model).toBe('');
    const activeCalls: any[] = await page.evaluate(() => (window as any).__ACTIVE_CALLS__);
    expect(activeCalls).toEqual([]);

    await page.getByLabel('Provider viết content').selectOption('p2');
    await expect.poll(() => page.evaluate(() => {
      const calls = (window as any).__ACTIVE_CALLS__ || [];
      return calls[calls.length - 1];
    })).toBe('p2');

    await page.getByLabel('Model viết content', { exact: true }).selectOption('text-model-3');
    await expect.poll(() => page.evaluate(() => {
      const calls = (window as any).__UPDATE_CALLS__ || [];
      return calls[calls.length - 1]?.payload?.defaultModel;
    })).toBe('text-model-3');
    const updateCalls: any[] = await page.evaluate(() => (window as any).__UPDATE_CALLS__);
    const lastUpdate = updateCalls[updateCalls.length - 1];
    expect(lastUpdate.id).toBe('p2');
    expect(lastUpdate.payload).toEqual({ defaultModel: 'text-model-3' });

    const imgConfig: any = await page.evaluate(() => (window as any).__IMAGE_CONFIG__);
    expect(imgConfig.providerId).toBe('p2');
  });

  test('AI Content keeps the text when image generation fails', async ({ page }) => {
    await page.getByRole('button', { name: 'AI Content', exact: true }).click();
    await page.getByLabel('Tạo ảnh minh hoạ bằng AI').check();
    await page.evaluate(() => { (window as any).__FAIL_IMAGE__ = true; });
    await page.getByPlaceholder('VD: Bí quyết năng lượng buổi sáng cho dân văn phòng...').fill('Chủ đề lỗi ảnh');
    await page.getByRole('button', { name: 'Tạo nội dung + Ảnh AI', exact: true }).click();
    await expect(page.getByText('Đã tạo nội dung')).toBeVisible();
    await expect(page.getByText('AI tạo ảnh đang gặp sự cố')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Thử tạo lại ảnh' })).toBeVisible();
    await expect(page.locator('textarea').nth(1)).toHaveValue('Nội dung được tạo bởi mock');
  });

  test('Report loads Facebook data only when clicking Tải báo cáo', async ({ page }) => {
    await expect(page.getByText('Chưa tải báo cáo')).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => (window as any).__LOCAL_CALLS__.length))
      .toBeGreaterThanOrEqual(2);

    const graphOnMount: string[] = await page.evaluate(() => (window as any).__GRAPH_CALLS__);
    expect(graphOnMount).toEqual([]);

    await page.getByRole('button', { name: 'Cài đặt', exact: true }).click();
    await page.getByRole('button', { name: 'Tổng quan', exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => (window as any).__LOCAL_CALLS__.length))
      .toBeGreaterThanOrEqual(4);

    const graphAfterTabSwitch: string[] = await page.evaluate(() => (window as any).__GRAPH_CALLS__);
    expect(graphAfterTabSwitch).toEqual([]);
    await expect(page.getByText('Chưa tải báo cáo')).toBeVisible();

    await page.getByRole('button', { name: 'Tải báo cáo', exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => (window as any).__GRAPH_CALLS__.length))
      .toBe(5);

    const graphCalls: string[] = await page.evaluate(() => (window as any).__GRAPH_CALLS__);
    expect(graphCalls).toEqual([
      'list_facebook_pages',
      'list_page_posts',
      'get_post_insights',
      'get_post_insights',
      'get_post_insights',
    ]);

    const totalCard = page.locator('.stat-card').filter({ hasText: 'Tổng tương tác' });
    await expect(totalCard.locator('.stat-row strong')).toHaveText('30');

    await expect(page.getByText(/Cập nhật lúc \d{2}:\d{2}/)).toBeVisible();

    const graphCountAfterReport = graphCalls.length;
    const localCountAfterReport = await page.evaluate(() => (window as any).__LOCAL_CALLS__.length);
    await page.getByRole('button', { name: 'Cài đặt', exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => (window as any).__LOCAL_CALLS__.length))
      .toBeGreaterThan(localCountAfterReport);
    await page.getByRole('button', { name: 'Tổng quan', exact: true }).click();

    const graphAfterSecondSwitch: string[] = await page.evaluate(() => (window as any).__GRAPH_CALLS__);
    expect(graphAfterSecondSwitch).toHaveLength(graphCountAfterReport);
  });

  test('AI Content explains image generation to a first-time user', async ({ page }) => {
    await page.getByRole('button', { name: 'AI Content', exact: true }).click();

    const guide = page.locator('.ai-guide');
    await expect(guide).toHaveCount(1);
    await expect(guide).toBeVisible();
    await expect(guide).toContainText('Tiêu đề + Nội dung');
    await expect(guide).toContainText('không cần viết prompt');
    await expect(guide).toContainText('Cách 1');
    await expect(guide).toContainText('Cách 2');
    await expect(guide).toContainText('Thư viện media');

    const imageCol = page.locator('.ai-image-col');
    await expect(imageCol.getByText('Phong cách ảnh', { exact: true })).toBeVisible();
    await expect(imageCol).toContainText('Quyết định màu sắc, ánh sáng');
    await expect(imageCol).toContainText('ảnh/video có sẵn');
    await expect(page.getByRole('button', { name: 'Tuỳ chọn', exact: true })).toHaveCount(0);

    const manual = page.getByRole('button', { name: 'Tạo ảnh', exact: true });
    await expect(manual).toHaveCount(1);
    await expect(manual).toBeDisabled();
    await expect(page.getByText('Nhập Tiêu đề hoặc Nội dung ở cột trái để bật nút này.')).toBeVisible();

    const guideBox = await guide.boundingBox();
    expect(guideBox).toBeTruthy();
    expect(guideBox!.height).toBeLessThanOrEqual(210);

    await page.getByPlaceholder('VD: Bí quyết năng lượng buổi sáng cho dân văn phòng...').fill('Bí quyết năng lượng buổi sáng');
    await page.getByRole('button', { name: 'Tạo nội dung', exact: true }).click();
    await expect(page.getByText('Đã tạo nội dung')).toBeVisible();

    await expect(page.getByText('Tạo 1 ảnh từ Tiêu đề + Nội dung hiện tại.')).toBeVisible();
    await expect(page.getByText('Nhập Tiêu đề hoặc Nội dung ở cột trái để bật nút này.')).toHaveCount(0);
    await expect(manual).toBeEnabled();
    await expect(manual).toHaveCount(1);
  });

  test('Buttons expose tooltips and Settings shows Giới thiệu tab', async ({ page }) => {
    const navButtons = page.locator('aside.sidebar nav button');
    const navCount = await navButtons.count();
    expect(navCount).toBe(8);
    for (let i = 0; i < navCount; i += 1) {
      const title = await navButtons.nth(i).getAttribute('title');
      expect(title && title.trim().length).toBeGreaterThan(5);
    }
    await expect(page.getByRole('button', { name: 'Tạo nội dung mới', exact: true })).toHaveAttribute('title', /.+/);

    await page.getByRole('button', { name: 'Cài đặt', exact: true }).click();
    const aboutTab = page.getByRole('button', { name: 'Giới thiệu', exact: true });
    await expect(aboutTab).toBeVisible();
    await expect(aboutTab).toHaveAttribute('title', /.+/);

    await aboutTab.click();
    await expect(page.getByRole('heading', { name: 'Giới thiệu phần mềm' })).toBeVisible();
    await expect(page.getByText('FlowPost AI Desktop')).toBeVisible();
    await expect(page.getByText('v0.4.0', { exact: true })).toBeVisible();
    await expect(page.getByText('Windows Credential Manager', { exact: true })).toBeVisible();
    await expect(page.getByText('C:\\Users\\Demo\\AppData\\Roaming\\vn.flowpost.desktop\\media')).toBeVisible();
  });
});