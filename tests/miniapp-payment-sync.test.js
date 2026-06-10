'use strict';

const path = require('path');

const repoRoot = path.resolve(__dirname, '..');

function flushPromises() {
  return new Promise(resolve => setImmediate(resolve));
}

function createPageHarness(pageFile, apiMock) {
  jest.resetModules();
  let pageConfig;
  global.Page = config => {
    pageConfig = config;
  };
  global.wx = {
    showLoading: jest.fn(),
    hideLoading: jest.fn(),
    showToast: jest.fn(),
    navigateTo: jest.fn(),
    redirectTo: jest.fn(),
    requestPayment: jest.fn(params => params.success && params.success())
  };

  jest.doMock(path.join(repoRoot, 'miniprogram', 'utils', 'api.js'), () => apiMock);
  jest.doMock(path.join(repoRoot, 'miniprogram', 'utils', 'safe.js'), () => ({
    applySafeArea: jest.fn()
  }));
  jest.doMock(path.join(repoRoot, 'miniprogram', 'utils', 'share.js'), () => ({
    enableShareMenu: jest.fn(),
    buildShare: jest.fn(input => input),
    buildTimelineShare: jest.fn(input => input)
  }));
  jest.doMock(path.join(repoRoot, 'miniprogram', 'utils', 'auth-state.js'), () => ({
    handleAuthExpired: jest.fn()
  }));
  jest.doMock(path.join(repoRoot, 'miniprogram', 'utils', 'rules.js'), () => ({
    getOrderStatuses: jest.fn(() => ['全部', '待支付', '待派单']),
    getOrderListActions: jest.fn(() => ['去支付']),
    getOrderDetailActions: jest.fn(() => ['继续支付'])
  }));

  require(pageFile);
  pageConfig.data = JSON.parse(JSON.stringify(pageConfig.data || {}));
  pageConfig.setData = updates => {
    Object.entries(updates).forEach(([key, value]) => {
      if (!key.includes('.')) {
        pageConfig.data[key] = value;
        return;
      }
      const parts = key.split('.');
      let target = pageConfig.data;
      parts.slice(0, -1).forEach(part => {
        if (!target[part] || typeof target[part] !== 'object') target[part] = {};
        target = target[part];
      });
      target[parts[parts.length - 1]] = value;
    });
  };
  return pageConfig;
}

describe('小程序支付成功同步逻辑', () => {
  afterEach(() => {
    delete global.Page;
    delete global.wx;
    jest.dontMock(path.join(repoRoot, 'miniprogram', 'utils', 'api.js'));
    jest.dontMock(path.join(repoRoot, 'miniprogram', 'utils', 'safe.js'));
    jest.dontMock(path.join(repoRoot, 'miniprogram', 'utils', 'share.js'));
    jest.dontMock(path.join(repoRoot, 'miniprogram', 'utils', 'auth-state.js'));
    jest.dontMock(path.join(repoRoot, 'miniprogram', 'utils', 'rules.js'));
  });

  test('checkout 支付成功后调用 syncOrderPayment 再进入支付结果页', async () => {
    const apiMock = {
      fetchProducts: jest.fn(),
      fetchProductById: jest.fn(),
      fetchWorkerById: jest.fn(),
      previewOrder: jest.fn(() => Promise.resolve({ canPay: true, selectionValid: true, payAmount: 1 })),
      createOrder: jest.fn(() => Promise.resolve({ id: 'DS_SYNC_CHECKOUT', amount: 1 })),
      preparePayment: jest.fn(() => Promise.resolve({ timeStamp: '1', nonceStr: 'n', package: 'prepay_id=x', signType: 'RSA', paySign: 's' })),
      syncOrderPayment: jest.fn(() => Promise.resolve({ id: 'DS_SYNC_CHECKOUT', paymentStatus: '已支付' }))
    };
    const page = createPageHarness(
      path.join(repoRoot, 'miniprogram', 'pages', 'checkout', 'checkout.js'),
      apiMock
    );
    page.data.product = { id: 32072, name: '测试商品', price: 1 };
    page.data.form = { wechat: '用户', gameName: 'Delta', gameId: '10001' };

    page.pay();
    await flushPromises();
    await flushPromises();
    await flushPromises();

    expect(global.wx.requestPayment).toHaveBeenCalledTimes(1);
    expect(apiMock.syncOrderPayment).toHaveBeenCalledWith('DS_SYNC_CHECKOUT');
    expect(global.wx.redirectTo).toHaveBeenCalledWith(expect.objectContaining({
      url: expect.stringContaining('orderId=DS_SYNC_CHECKOUT')
    }));
    expect(global.wx.redirectTo).toHaveBeenCalledWith(expect.objectContaining({
      url: expect.stringContaining('status=success')
    }));
  });

  test('checkout 预览覆盖 selectedWorker 时仍允许可接单打手支付', async () => {
    const apiMock = {
      fetchProducts: jest.fn(),
      fetchProductById: jest.fn(),
      fetchWorkerById: jest.fn(),
      previewOrder: jest.fn(() => Promise.resolve({
        canPay: true,
        selectionValid: true,
        payAmount: 269,
        selectedWorker: {
          id: 'worker_1001',
          codeName: '青锋',
          status: '可接单',
          canBeSelected: true,
          hourPrice: 268
        }
      })),
      createOrder: jest.fn(() => Promise.resolve({ id: 'DS_WORKER_ORDER', amount: 269 })),
      preparePayment: jest.fn(() => Promise.resolve({ timeStamp: '1', nonceStr: 'n', package: 'prepay_id=x', signType: 'RSA', paySign: 's' })),
      syncOrderPayment: jest.fn(() => Promise.resolve({ id: 'DS_WORKER_ORDER', paymentStatus: '已支付' }))
    };
    const page = createPageHarness(
      path.join(repoRoot, 'miniprogram', 'pages', 'checkout', 'checkout.js'),
      apiMock
    );
    page.data.product = { id: 32072, name: '测试商品', price: 1 };
    page.data.selectedWorker = {
      id: 'worker_1001',
      codeName: '青锋',
      status: '可接单',
      canOrder: true,
      canBeSelected: true,
      hourPrice: 268
    };
    page.data.form = { wechat: '用户', gameName: 'Delta', gameId: '10001' };

    await page.refreshPreview();
    page.pay();
    await flushPromises();
    await flushPromises();
    await flushPromises();

    expect(global.wx.showToast).not.toHaveBeenCalledWith(expect.objectContaining({
      title: '指定护航当前不可接单'
    }));
    expect(apiMock.createOrder).toHaveBeenCalled();
    expect(global.wx.requestPayment).toHaveBeenCalledTimes(1);
  });

  test('订单列表去支付成功后同步订单并刷新列表', async () => {
    const apiMock = {
      fetchOrders: jest.fn(() => Promise.resolve([])),
      getOrderStatuses: jest.fn(() => ['全部', '待支付', '待派单']),
      updateOrderStatus: jest.fn(),
      preparePayment: jest.fn(() => Promise.resolve({ timeStamp: '1', nonceStr: 'n', package: 'prepay_id=x', signType: 'RSA', paySign: 's' })),
      syncOrderPayment: jest.fn(() => Promise.resolve({ id: 'DS_SYNC_LIST', paymentStatus: '已支付' }))
    };
    const page = createPageHarness(
      path.join(repoRoot, 'miniprogram', 'pages', 'orders', 'orders.js'),
      apiMock
    );
    page.data.orders = [{
      id: 'DS_SYNC_LIST',
      status: '待支付',
      paymentStatus: '待支付',
      productId: 32072,
      product: { image: '/images/slices/product-stage.png' }
    }];
    page.data.filtered = page.data.orders;

    page.payOrder('DS_SYNC_LIST');
    await flushPromises();
    await flushPromises();
    await flushPromises();

    expect(global.wx.requestPayment).toHaveBeenCalledTimes(1);
    expect(apiMock.syncOrderPayment).toHaveBeenCalledWith('DS_SYNC_LIST');
    expect(apiMock.fetchOrders).toHaveBeenCalled();
    expect(global.wx.navigateTo).toHaveBeenCalledWith(expect.objectContaining({
      url: expect.stringContaining('orderId=DS_SYNC_LIST')
    }));
  });

  test('支付成功同步失败时仍进入成功页，等待后端回调最终确认', async () => {
    const apiMock = {
      fetchOrderById: jest.fn(),
      getProgressSteps: jest.fn(() => ['待支付', '待派单']),
      updateOrderStatus: jest.fn(),
      preparePayment: jest.fn(() => Promise.resolve({ timeStamp: '1', nonceStr: 'n', package: 'prepay_id=x', signType: 'RSA', paySign: 's' })),
      syncOrderPayment: jest.fn(() => Promise.reject(new Error('sync failed')))
    };
    const page = createPageHarness(
      path.join(repoRoot, 'miniprogram', 'pages', 'order-detail', 'order-detail.js'),
      apiMock
    );
    page.data.order = {
      id: 'DS_SYNC_DETAIL',
      status: '待支付',
      paymentStatus: '待支付',
      productId: 32072
    };

    page.payOrder();
    await flushPromises();
    await flushPromises();
    await flushPromises();

    expect(apiMock.syncOrderPayment).toHaveBeenCalledWith('DS_SYNC_DETAIL');
    expect(global.wx.redirectTo).toHaveBeenCalledWith(expect.objectContaining({
      url: expect.stringContaining('status=success')
    }));
  });
});
