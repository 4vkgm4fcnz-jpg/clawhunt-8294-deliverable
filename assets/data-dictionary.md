# 野屿输入数据字典

[catalog.json](catalog.json) 根为商品数组，顺序即精选顺序。商品均虚构，价格按整数分，不用浮点运算累计。

|字段|类型与约束|
|---|---|
| id | 非空小写 ASCII 商品键，全局唯一 |
| category | 过夜、营地家具、照明餐厨之一 |
| name / description | 中文显示名称 / 简介；搜索同时匹配该两项和 category |
| price | 正整数分；同商品不同颜色同价 |
| image / tone | 同目录 SVG 文件名 / 六位十六进制卡片底色 |
| variants | 两个颜色对象的数组，首个为默认；id 为全局唯一的“商品键-颜色键”，label 为显示色名，stock 为非负整数；0 表示缺货 |

会话键：`wildisle:bag:v1`，值为 JSON：`items` 从 SKU 键映射到正整数件数；`code` 是已应用优惠码，空字符串表示未填；`delivery` 为 `trail`（山脚线）或 `express`（直达线）。不是订单或用户资料。恢复测试：用浏览器开发者工具的会话存储编辑器，把该键的值设为 `{` 后刷新；再设为 `{"items":{"bogus":3,"ridge-moss":99,"ridge-sand":1},"code":" wild60 ","delivery":"express"}` 后刷新。
