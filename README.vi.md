<div align="center">

<br>

<img src="docs/logo.svg" width="64" alt="PoseWear">

# PoseWear

**Thư viện ảnh tham chiếu & studio sáng tạo trên trình duyệt cho vẽ, nhiếp ảnh và tạo ảnh AI**

12 thư viện chọn lọc · Hơn 5.700 tư liệu tham chiếu · Prompt song ngữ Trung & Anh · Mở là dùng, không tài khoản, không gói trả phí.

[![Dùng trực tuyến](https://img.shields.io/badge/demo-posewear.pages.dev-ff2442?style=flat)](https://posewear.pages.dev/)
[![12 thư viện](https://img.shields.io/badge/libraries-12%20%C2%B7%205%2C700%2B-111111?style=flat)](#tổng-quan-12-thư-viện)
[![GitHub release](https://img.shields.io/github/v/release/atuizz/posewear?style=flat&color=111111)](CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-111111?style=flat)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/atuizz/posewear?style=flat&color=111111)](https://github.com/atuizz/posewear/stargazers)

**[Dùng trực tuyến](https://posewear.pages.dev/)** · [Điểm nổi bật](#điểm-nổi-bật) · [12 thư viện](#tổng-quan-12-thư-viện) · [Cách tạo ảnh](#ba-cách-tạo-ảnh) · [Chạy cục bộ](#chạy-cục-bộ) · [简体中文](README.md) · [English](README.en.md) · [日本語](README.ja.md) · [Türkçe](README.tr.md) · [Nhật ký thay đổi](CHANGELOG.md)

<br>

<img src="docs/banner.jpg" alt="Chân dung + tư thế + trang phục = kết quả" width="900">

<sub>Ví dụ do AI tạo bằng chân dung, tư thế và trang phục từ PoseWear làm tham chiếu. Quyền hình ảnh nguồn thuộc về các tác giả gốc; xem mục Nguồn và giấy phép bên dưới.</sub>

</div>

> [!CAUTION]
> **Cẩn thận với trang mạo danh**: kênh chính thức duy nhất là [posewear.pages.dev](https://posewear.pages.dev/) và kho mã nguồn này — hoàn toàn miễn phí, không cần tài khoản và không có gói trả phí. PoseWear không có ứng dụng Windows hay Android, và không bao giờ phân phối tệp exe/apk qua bất kỳ dịch vụ chia sẻ tệp nào. Các trang như `posewear.cn` hay `posewear.art` tự xưng chính thức, cung cấp tải exe/apk hoặc yêu cầu đăng nhập, trả tiền đều là giả mạo — tuyệt đối không tải xuống, đăng nhập, thanh toán hay nhập API Key tại đó.

---

## Điểm nổi bật

### Studio Bảng Vẽ Không Gian Vô Hạn · Dây Dẫn Ngữ Nghĩa, Ghi Chú Prompt & Thử Đồ

<p align="center">
  <img src="docs/studio-en.jpg" alt="Studio bảng vẽ không gian vô hạn với thẻ kéo thả, ghi chú nối prompt, dây dẫn ngữ nghĩa và nút xem trước đầu ra" width="900">
</p>

Bảng tham chiếu nay đã trở thành **Bảng Vẽ Không Gian Vô Hạn hỗ trợ kéo-thả & thu-phóng thực thụ** — kết hợp moodboard kiểu PureRef với studio tạo ảnh AI đa tham chiếu trực tiếp:

- **Di chuyển vô hạn & Thu phóng theo con trỏ**: lăn chuột thu phóng (`35%–240%`), kéo vùng trống để di chuyển, phím `0` để vừa khung nhìn, «Sắp xếp» tự động và chế độ **Tập trung toàn màn hình**
- **Thẻ tham chiếu kéo thả & đổi kích thước**: khu vực riêng cho nhân vật, trang phục, tư thế, **kiểu tóc và bối cảnh** (hỗ trợ chọn thư viện và kéo-thả ảnh cục bộ); hiển thị thứ tự gửi (`1 / 2 / 3`) và góc chụp, kéo tự do, đổi cỡ từ góc dưới phải, cùng thanh thao tác nhanh (đổi tư liệu / đổi góc / lật gương / xóa)
- **Ghi chú đạo diễn nối trực tiếp vào Prompt**: nhấp đúp vùng trống hoặc nhấn `+ Ghi chú` để ghi yêu cầu ánh sáng, bố cục, cảm xúc — bật `↳ Prompt` để tự động chèn vào prompt và nối dây trực tiếp
- **Dây dẫn Bézier & Nút Xem Trước Đầu Ra**: dây nối mượt mà dẫn toàn bộ ảnh tham chiếu và ghi chú tới khung xem trước theo đúng tỷ lệ ảnh; ảnh tạo xong tự ghim ngay trên bảng vẽ để so sánh nhiều phiên bản và nhấn «Dùng làm bản gốc»
- **Công thức phối đồ & Xuất đa nền tảng**: lưu bộ nhân vật/trang phục/bối cảnh thành **Công thức** có tên (hỗ trợ **Giữ tư thế** chỉ đổi nhân vật & sao lưu JSON); **12 phong cách**, **9 góc máy**, **prompt phủ định**, **Chép PNG vào bộ nhớ tạm** và xuất **Midjourney / SD·NovelAI / JSON**

---

### So Sánh Song Song 2–4 Ảnh · Kiểm Tra Sắc Độ 3 Bậc (Notan) & Bóng Dáng

<p align="center">
  <img src="docs/compare-en.jpg" alt="Studio so sánh song song 4 ảnh với lưới bố cục, lật ngang, sắc độ 3 bậc và đổi góc trực tiếp" width="900">
</p>

<p align="center">
  <img src="docs/lightbox-en.jpg" alt="Trình xem lớn với so sánh kéo màn phác thảo và bản đồ độ sâu kèm lưới bố cục" width="900">
</p>

Mỗi tư thế đều có cặp **phác thảo nét vẽ** và **bản đồ độ sâu** trùng khớp từng góc chụp. Hỗ trợ lật thẻ tại chỗ, **so sánh song song 2–4 tư liệu** (từ thanh chọn hàng loạt, bảng nổi hoặc `⌘K`) và trình xem lớn cho họa sĩ:

- **`Z` / Nhấp đúp ảnh**: phóng to 2× và kéo tự do để soi nếp vải, bàn tay và phối cảnh khớp
- **`H` Lật ngang & `G` Lưới bố cục**: kiểm tra đối xứng, trọng tâm và lưới 1/3 / trục tâm đỏ (đồng bộ toàn bộ thẻ trong chế độ so sánh)
- **`B` Đen trắng / Sắc độ 3 bậc (Notan) & Bảng màu tự động**: chuyển vòng Đen trắng → Sắc độ 3 bậc → Tắt, cùng trích xuất tự động 5 mã màu `#HEX` (nhấn để sao chép)
- **`U` Kiểm tra bóng dáng (Silhouette)**: bộ lọc SVG thuần kiểm tra hình khối rõ nét (tương thích cả ảnh liên kết ngoài không lỗi CORS, tự đảo sắc cho bản đồ độ sâu)
- **`V` So sánh kéo màn**: kéo rèm trực tiếp giữa bản phác thảo và bản đồ độ sâu cùng góc chụp

---

<table>
  <tr>
    <td width="33.3%" valign="top">
      <img src="docs/home-en.jpg" alt="Thư viện trang phục với bộ lọc ô màu trực quan"><br>
      <b>Lọc ô màu trực quan × Prompt song ngữ</b><br>
      <sub>Lọc trang phục bằng chấm màu thực tế; khi sao chép thẻ đơn hay cả bộ đều tự kèm liên kết ảnh đúng góc đã chọn.</sub>
    </td>
    <td width="33.3%" valign="top">
      <img src="docs/dark-en.jpg" alt="Giao diện tối và không gian làm việc nổi"><br>
      <b>Nền tối × Không gian làm việc nổi</b><br>
      <sub>Vừa duyệt vừa gom tư liệu, mở so sánh song song, chỉnh prompt và tạo ảnh ngay trong thanh nổi cuối màn hình.</sub>
    </td>
    <td width="33.3%" valign="top">
      <img src="docs/mobile-en.jpg" alt="Duyệt và lật thẻ trên điện thoại"><br>
      <b>Tối ưu cảm ứng trên di động</b><br>
      <sub>Lật tư thế, đổi góc chụp, tạo ảnh và dùng bố cục studio gọn gàng không tràn viền ngay cả trên màn hình 320px.</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%" valign="top">
      <b>Luyện ký họa toàn màn hình (Gesture Studio)</b><br>
      Vào thẳng buổi luyện tập không xao nhãng từ danh sách đang lọc — hẹn giờ <code>30s / 60s / 2m / 5m</code>, số lượng <code>5 / 10 / 20 / Không giới hạn</code>, âm báo tùy chọn, lật ngang / lưới / sắc độ 3 bậc / bóng dáng / đổi độ sâu và bảng tổng kết có thể nhấn xem lại.
    </td>
    <td width="50%" valign="top">
      <b>Lịch sử cục bộ & Truy vết ảnh tham chiếu</b><br>
      Toàn bộ ảnh tạo ra được lưu trong IndexedDB của trình duyệt, hỗ trợ lọc theo chế độ (Thử đồ / Tạo ảnh), tìm prompt hoặc mô hình, xem lại dải ảnh tham chiếu đã dùng trong trình xem lớn, tải đơn lẻ hoặc xuất ZIP hàng loạt.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <b>Bảng lệnh toàn cục (⌘K) & Bộ chọn nhanh</b><br>
      Nhấn <code>⌘K</code> / <code>Ctrl+K</code> ở bất kỳ đâu để mở 12 thư viện, công cụ bảng vẽ vô hạn, Công thức, So sánh song song, Luyện ký họa hay đổi giao diện; bộ chọn có lọc danh mục, «Chỉ xem yêu thích» và kéo-thả tải ảnh.
    </td>
    <td width="50%" valign="top">
      <b>Giao diện 5 ngôn ngữ × Riêng tư cục bộ</b><br>
      Hỗ trợ chuyển đổi Tiếng Trung, Tiếng Anh, Tiếng Nhật, Tiếng Việt và Tiếng Thổ Nhĩ Kỳ (độc lập với ngôn ngữ prompt); yêu thích, công thức, bố cục bảng vẽ và API Key chỉ lưu trên trình duyệt của bạn.
    </td>
  </tr>
</table>

---

## Tổng quan 12 thư viện

| Nhóm | Thư viện | Số lượng | Điểm nổi bật |
| :--- | :--- | :---: | :--- |
| **Tư thế** | Tư thế · Tư thế độ sâu | `288` × 2 | Phác thảo và bản đồ độ sâu đi theo cặp đúng góc chụp, lật tại chỗ, so sánh song song & kéo màn |
| **Nhân vật** | Chân dung · Biểu cảm · Kiểu tóc | `1.499` / `95` / `122` | Chân dung hư cấu CC0, biểu cảm ICT-FaceKit phân cấp cường độ, nhiều biến thể màu tóc |
| **Trang phục** | Trang phục · Trang phục anime · Cổ phục | `1.407` / `1.760` / `57` | Lọc theo ô màu và món đồ, bao phủ trang phục đời thường, anime và trang phục cổ đại |
| **Bối cảnh & Vật dụng** | Bối cảnh · Ánh sáng · Đạo cụ · Nội thất | `64` / `50` / `32` / `41` | Đa góc nhìn, hoàn thiện không gian, nguồn sáng, đạo cụ cầm tay và bày trí |

---

## Ba cách tạo ảnh

| Cách dùng | Phù hợp khi | Cơ chế hoạt động |
| :--- | :--- | :--- |
| **API Key đám mây** | Dùng ngay mô hình 2026 & hàng đợi nền | Hỗ trợ OpenAI (`gpt-image-2.5` / `1`), Gemini (`gemini-nano-banana-2.1` / `3.1`), Seedream `5.5 / 5.0` cùng **6 cài đặt sẵn trung chuyển** (OpenAI Images, xAI Grok, FLUX.2, Qwen-Image, Gemini Relay, Cổng cục bộ) và hàng đợi Web Worker chạy nền. [Hướng dẫn trung chuyển →](docs/image-relays.md) |
| **Engine cục bộ** | Ưu tiên riêng tư tuyệt đối, không tốn phí API | Kết nối trực tiếp **ComfyUI** (hỗ trợ native **MiniMax H3 Image** 0–16 ảnh tham chiếu qua `npm run start:minimax`, cùng img2img, **ControlNet Depth** và **Qwen-Image-Edit**) hoặc **stable-diffusion.cpp** (`sd-server`) trên máy bạn. [Hướng dẫn thiết lập →](docs/local-engines.md) |
| **AI Agent (MCP)** | Giao cho Codex / Claude tự tìm ảnh tham chiếu | Kèm máy chủ MCP stdio chỉ đọc và Skill chọn ảnh để agent tự tra cứu 12 thư viện, chọn đúng góc chụp và lắp prompt kèm đường dẫn ảnh. [Tài liệu MCP →](mcp/README.md) |

```sh
# Kết nối MCP cục bộ (ví dụ với Codex)
codex mcp add posewear -- node "$PWD/mcp/server.mjs"
```

> Sau khi kết nối, chỉ cần hỏi: «Tìm một tư thế ngồi góc nghiêng kèm một bộ đồ mùa xuân, gửi mình prompt và đường dẫn ảnh tham chiếu.»

---

## Chạy cục bộ

Yêu cầu **Node.js 22.12+** — không cần bundler, không cần cơ sở dữ liệu:

```sh
git clone https://github.com/atuizz/posewear.git
cd posewear
npm ci
npm start
```

Mở `http://127.0.0.1:8787/`. Duyệt thư viện, lưu yêu thích và sao chép prompt đều không cần tài khoản hay API Key; danh mục công khai được nạp ở lần mở đầu và hình ảnh tải theo nhu cầu.

- **Không tài khoản**: không đăng ký, không theo dõi phía máy chủ
- **Lưu hoàn toàn trên máy**: yêu thích, công thức, bố cục bảng vẽ, cài đặt và API Key chỉ nằm trong `localStorage`; lịch sử tạo ảnh nằm trong IndexedDB
- **Xóa sạch tức thì**: xóa dữ liệu trang web trên trình duyệt là dọn hết mọi trạng thái cục bộ

<details>
<summary><b>Phím tắt thường dùng</b></summary>

| Phím | Chức năng |
| :---: | :--- |
| `⌘K` / `Ctrl+K` | Mở bảng lệnh toàn cục (thư viện, bảng vẽ vô hạn, công thức, so sánh, ký họa, cài đặt) |
| `/` | Đưa con trỏ vào ô tìm kiếm |
| `R` | Chọn ngẫu nhiên một tư liệu |
| `T` | Chuyển giao diện sáng / tối (dùng được cả trong thư viện và trình xem lớn) |
| `L` | Đổi ngôn ngữ mô tả tư liệu (Trung / Anh) |
| `1` – `9` | Nhảy nhanh giữa các thư viện |
| `←` `→` / `↑` `↓` | Trình xem lớn: chuyển mục trước / sau, đổi góc chụp |
| `Z` / `H` / `G` / `B` / `U` / `V` | Trình xem / So sánh: phóng 2× / lật ngang / lưới / đen trắng & 3 bậc / bóng dáng / so sánh độ sâu |
| `0` / `Space` + kéo | Bảng vẽ vô hạn: vừa khung nhìn / di chuyển bảng (`Space` tạm dừng/tiếp tục trong ký họa) |
| `F` / `A` / `C` / `S` | Trình xem lớn: yêu thích / thêm vào bộ / sao chép prompt / sao chép liên kết chia sẻ |
| `Esc` | Đóng trình xem lớn, so sánh, công thức, ký họa, bảng lệnh hoặc thoát chế độ tập trung |

</details>

---

## Phát triển & Kiểm thử

Kiến trúc thuần tĩnh: **JS thuần + kịch bản dựng Python + Cloudflare Pages** (không framework, không bundler). Giao diện hỗ trợ năm ngôn ngữ: Tiếng Trung giản thể, Tiếng Anh, Tiếng Nhật, Tiếng Việt và Tiếng Thổ Nhĩ Kỳ. Xem [AGENTS.md](AGENTS.md) để biết chi tiết dựng bản phát hành và triển khai.

```sh
# Bộ kiểm thử hồi quy ngoại tuyến (14 bộ — không cần kho ảnh gốc)
npm run test:offline

# Bộ kiểm thử toàn trang (chạy cùng bản xem trước cục bộ hoặc staging)
npm test
```

Phiên bản hiện tại **v1.6.0** (2026-12-03) · [Xem toàn bộ nhật ký thay đổi](CHANGELOG.md)

---

## Nguồn và giấy phép

Mã nguồn, văn bản giao diện và kịch bản dựng phát hành theo giấy phép [MIT](LICENSE): cho phép tự triển khai, phát triển tiếp, đóng gói ứng dụng hoặc vận hành thương mại — **với một điều kiện duy nhất: không sử dụng tên PoseWear, không mạo danh dự án chính thức và ghi rõ nguồn**.

Bản quyền hình ảnh tách biệt với giấy phép mã nguồn: một số thư viện nguồn dưới đây hạn chế sử dụng thương mại hoặc phân phối lại. Hãy tự liên hệ xác nhận quyền với tác giả gốc trước khi dùng cho mục đích thương mại.

| Thư viện | Nguồn & Giấy phép |
| :--- | :--- |
| Tư thế, tư thế độ sâu, trang phục, trang phục anime | ギア / [@giaaibusi](https://x.com/giaaibusi) — vui lòng liên hệ tác giả trước khi dùng thương mại hoặc đăng lại. [Phác thảo](https://ai-pose-gallery.pages.dev/) · [Độ sâu](https://ai-pose-depth-gallery.pages.dev/) · [Trang phục](https://ai-costume-gallery.pages.dev/) · [Trang phục anime](https://ai-costume-anime-gallery.pages.dev/) |
| Chân dung | Chân dung AI hư cấu của @agi_aibusi (CC0); tác giả mong không sao chép hàng loạt nguyên trạng. [AI Portrait Gallery](https://ai-portrait-gallery.pages.dev/) |
| Kiểu tóc & một phần trang phục anime | たき AI / CharaDB — nhãn CC0, ảnh tải trực tiếp từ trang gốc. [CharaDB](https://charadb-2fi.pages.dev/) |
| Biểu cảm | WaveSpeed AI Emotion Gallery; mô hình đầu ICT-FaceKit (© USC Institute for Creative Technologies, MIT) |
| Cổ phục, bối cảnh, ánh sáng, đạo cụ, nội thất | Shisei / wquguru (CC0 1.0) |

<div align="center">

<br>

<sub>Lấy cảm hứng từ <a href="https://github.com/wzc520pyfm/gen-ai-pose-image">gen-ai-pose-image</a> và <a href="https://github.com/paipiange/nvzhuang">nvzhuang</a> — xin chân thành cảm ơn.</sub>

</div>
