# Weverse 账号 Excel 工具

一个用于生成 Weverse 项目账号导入 Excel 的桌面工具。

## 功能

- 根据公告链接和代理昵称生成文件名，例如 `evan-37046-hici.xlsx`
- 批量解析账号文本
- 预览导入字段并标红问题数据
- 导出固定表头的 Excel：`email`、`password`、`lastname`、`firstname`、`phonecountrycode`、`phonenumber`、`birthDate`
- 电话列按文本写入，避免手机号开头 `0` 被 Excel 吃掉
- 支持生日多格式输入并统一导出为 `YYYYMMDD`
- 支持手机号国家码：`86`、`82`、`81`、`852`、`886`、`61`

## 开发

```bash
npm install
npm start
```

## 测试

```bash
npm test
```

## 打包 Windows 便携版

```bash
npm run pack:win
```

默认导出的 Excel 会保存到程序所在目录。
