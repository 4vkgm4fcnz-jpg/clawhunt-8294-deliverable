# 野屿 WILDISLE · #8294

困难 Visual Coding 题：构建原创露营商店，从图册导航做到带 SKU 库存与优惠后包邮的模拟订单。三轮任务见 [spec.md](spec.md)，逐条验收见 [rubric.md](rubric.md)。

在题包根目录启动 Python 3 静态服务，无需安装依赖：

```sh
python3 -m http.server 8294 --bind 127.0.0.1
```

在现代浏览器打开 <http://127.0.0.1:8294/reference/>。不要双击 HTML：浏览器用 ES Modules 同源读取 JSON。购物袋使用标签页会话存储；测试刷新恢复请在同一标签页进行。无需账户，无真实支付。

另开终端，在题包根目录运行（Node 20+）：

```sh
python3 verify.py
node --test --test-reporter=dot reference/*.test.cjs
```

- [assets/](assets/)：JSON 目录、数据字典、布局蓝图、图标、山谷与 6 张装备 SVG。
- [reference/](reference/)：HTML/CSS、浏览器交互、共用的业务算法及 JS 单测。
- [verify.py](verify.py)：离线结构、数据、链接、编号与疑似敏感内容检查；不替代浏览器验收。
- [SOURCES.md](SOURCES.md) 与 [LICENSE](LICENSE)：创作来源、署名、训练和改写许可。
