# Kind of Us 官網

整理台灣公益資訊的網站：https://kind-of-us.vercel.app

## 這個網站是怎麼運作的
| 角色 | 服務 | 費用 |
|---|---|---|
| 存放網站內容（單位、文章、文字） | GitHub（kindofus-tw/Kind-of-Us） | 免費 |
| 後台（登入、改單位、寫文章） | Pages CMS — https://app.pagescms.org | 免費 |
| 把網站放上網路 | Vercel（推到 main 自動部署） | 免費 |

在後台按「Save」後，大約 1 分鐘網站就會自動更新。

## 日常操作
1. 打開 https://app.pagescms.org ，按「Sign in with GitHub」
2. 選擇 Kind-of-Us
3. 左邊選單：
   - **公益單位**：新增、修改、刪除、拖曳排序單位；每個單位可填資料來源
   - **社會議題文章**：右上角「Add an entry」新增文章；「草稿」打勾就先不公開
   - **網站文字**：關於、四個信念、引言、聯繫資訊

## 技術資訊
- 純靜態網站，無框架；`scripts/build.mjs` 在部署時把 `content/posts/*.json` 整理成 `data/posts.json`，輸出到 `dist/`
- 內容：`content/orgs.json`、`content/site.json`、`content/posts/*.json`
- 圖片：`images/uploads/`
- 後台設定：`.pages.yml`
- Vercel 設定：`vercel.json`
- 這個 repo 放在 GitHub 組織裡，Vercel 免費方案只能部署組織的「公開」repo，請維持公開。
