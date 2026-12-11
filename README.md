# Kind of Us 官網

整理台灣公益資訊的網站，網址：https://kind-of-us.vercel.app

## 架構
| 角色 | 服務 | 費用 |
|---|---|---|
| 存放網站程式 | GitHub（kindofus-tw/Kind-of-Us） | 免費 |
| 網站上線 | Vercel（推到 main 會自動部署） | 免費（Hobby） |
| 資料與登入 | Supabase（Kind of Us Project） | 免費（約一週沒使用會暫停，按 Resume 即可） |

## 後台
- 網址：https://kind-of-us.vercel.app/admin.html
- 只有 Supabase `admins` 名單裡的帳號能進入、修改公益單位、文章與「關於」文字
- 一般會員可以收藏單位、發表與刪除自己的文章

## 檔案
- `index.html`、`css/style.css`、`js/main.js`：前台（Design 稿的獨立雜誌風格、深墨綠）
- `admin.html`：後台

## 注意
- 這個 repo 放在 GitHub 組織裡，Vercel 免費方案只能部署組織的「公開」repo，請維持公開。
- 程式裡的 Supabase 金鑰是公開用金鑰，資料權限由 Supabase 的 RLS 規則控制。
