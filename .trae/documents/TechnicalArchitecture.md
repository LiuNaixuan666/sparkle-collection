# SparkleCollection - 技术架构文档

## 1. 项目概述

**项目名称**: SparkleCollection
**项目类型**: 移动优先单页Web应用 (SPA)
**技术选型**: 纯前端（无后端依赖）

---

## 2. 技术栈详情

| 层级 | 技术 | 用途 |
|------|------|------|
| 结构层 | HTML5 | 语义化 markup |
| 表现层 | CSS3 | 样式、动画、响应式 |
| 交互层 | Vanilla JavaScript (ES6+) | 业务逻辑 |
| AI层 | TensorFlow.js + MobileNet | 设备端图像分类 |
| 存储层 | LocalStorage | 数据持久化 |

### 2.1 外部依赖
- TensorFlow.js CDN: `https://cdn.jsdelivr.net/npm/@tensorflow/tfjs`
- MobileNet模型: `https://storage.googleapis.com/tfjs-models/tfjs/mobilenet_v1_0.25_224/model.json`

### 2.2 资源限制
- 最大上传图片: 5MB
- LocalStorage限制: 约5-10MB（视浏览器）
- 支持格式: JPG, PNG, WebP

---

## 3. 文件结构

```
/workspace/
├── index.html          # 主应用文件（包含所有HTML/CSS/JS）
└── .trae/
    └── documents/
        ├── PRD.md      # 产品需求文档
        └── README.md   # 本文档
```

---

## 4. 模块设计

### 4.1 核心模块

#### App (主控制器)
- 初始化应用状态
- 管理视图切换
- 协调子模块通信

#### ImageHandler (图片处理)
- 处理文件上传/相机拍照
- 图片压缩与Base64编码
- 调用TensorFlow.js进行图像分析

#### CollectionManager (收藏管理)
- 收藏品CRUD操作
- 数据校验
- 统计计算

#### Gallery (图鉴)
- 图鉴数据管理
- 网格渲染
- 状态筛选

#### StorageManager (存储管理)
- LocalStorage封装
- 数据序列化/反序列化
- 导出/导入功能

### 4.2 状态管理
```javascript
const AppState = {
  currentView: 'home',      // home | camera | collection | gallery
  collection: [],           // 用户收藏列表
  gallery: [],              // 图鉴数据
  isLoading: false,
  lastRecognition: null
};
```

---

## 5. 数据流

```
用户上传图片
    ↓
ImageHandler 处理图片
    ↓
TensorFlow.js + MobileNet 分析
    ↓
返回识别结果（置信度）
    ↓
用户手动确认/选择对应棱石卡片
    ↓
CollectionManager 添加到收藏
    ↓
StorageManager 持久化
```

---

## 6. 响应式断点

| 设备 | 宽度 | 布局调整 |
|------|------|----------|
| 手机 | < 640px | 单列，底部导航 |
| 平板 | 640-1024px | 双列网格 |
| 桌面 | > 1024px | 多列网格，侧边栏 |

---

## 7. 性能考量

- 图片压缩: 限制最大尺寸 800x800
- 懒加载: 图鉴图片延迟加载
- 防抖: 搜索输入防抖 300ms
- 节流: 滚动事件节流

---

## 8. 浏览器兼容

- Chrome 80+
- Safari 14+
- Firefox 75+
- Edge 80+
- 不支持IE

---

## 9. 可访问性

- 语义化HTML标签
- ARIA标签支持
- 键盘导航支持
- 足够的颜色对比度
