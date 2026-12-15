import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const BASE_URL = process.env.APP_URL || "http://127.0.0.1:3000";
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ARTIFACT_OUT_DIR =
  process.env.ARTIFACT_OUT_DIR ||
  path.join(process.cwd(), "test-results");

fs.mkdirSync(ARTIFACT_OUT_DIR, { recursive: true });

// Minimal pure-Node PNG generator (RGBA) so we can upload valid portrait/landscape/square images
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createSolidPng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowStride = 1 + width * 4;
  const raw = Buffer.alloc(rowStride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowStride;
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 4;
      const stripe = ((x + y) % 40) < 20;
      raw[idx] = stripe ? rgba[0] : Math.max(0, rgba[0] - 40);
      raw[idx + 1] = stripe ? rgba[1] : Math.max(0, rgba[1] - 40);
      raw[idx + 2] = stripe ? rgba[2] : Math.max(0, rgba[2] - 40);
      raw[idx + 3] = rgba[3];
    }
  }

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function parsePngDimensions(buffer) {
  const sig = buffer.subarray(0, 8);
  assert.deepEqual(
    sig,
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    "File is not a valid PNG"
  );
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  return { width, height };
}

async function main() {
  const imgLandscapePath = path.join(ARTIFACT_OUT_DIR, "test-landscape.png");
  const imgPortraitPath = path.join(ARTIFACT_OUT_DIR, "test-portrait.png");
  const imgSquarePath = path.join(ARTIFACT_OUT_DIR, "test-square.png");
  const imgReplacementPath = path.join(ARTIFACT_OUT_DIR, "test-replace.png");

  fs.writeFileSync(imgLandscapePath, createSolidPng(420, 260, [34, 139, 230, 255]));
  fs.writeFileSync(imgPortraitPath, createSolidPng(260, 420, [230, 73, 128, 255]));
  fs.writeFileSync(imgSquarePath, createSolidPng(320, 320, [64, 192, 87, 255]));
  fs.writeFileSync(imgReplacementPath, createSolidPng(360, 280, [250, 176, 5, 255]));

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ["--no-sandbox"],
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    acceptDownloads: true,
  });

  const page = await context.newPage();

  const consoleErrors = [];
  page.on("pageerror", (err) => consoleErrors.push(err.message));

  // Route AI endpoints deterministically to test payloads + UI contract without requiring external key
  let capturedDialoguePayload = null;
  let rewriteFailOnce = true;

  await page.route("**/api/ai/dialogue", async (route) => {
    const req = route.request();
    capturedDialoguePayload = JSON.parse(req.postData() || "{}");
    const seedingType = capturedDialoguePayload?.seedingType || "";
    const count = capturedDialoguePayload?.messageCount || 6;
    const messages = [
      {
        id: "ai_msg_1",
        sender: "customer",
        kind: "text",
        text: `Shop ơi, cho em hỏi (${seedingType}) về Máy hút chân không BJOB với ạ?`,
        images: [],
        timestampText: "16:10",
        showTime: true,
        reactions: [],
        pageBreakAfter: false,
      },
      {
        id: "ai_msg_2",
        sender: "shop",
        kind: "text",
        text: "Dạ chào chị Thảo, Máy hút chân không BJOB có chế độ Khô/Ẩm riêng nên xử lý đồ ẩm rất gọn ạ.",
        images: [],
        timestampText: "16:12",
        showTime: true,
        reactions: [],
        pageBreakAfter: false,
      },
      {
        id: "ai_msg_3",
        sender: "customer",
        kind: "text",
        text: "Vậy khi hút đồ ướp gia vị có bị trào nước lên miệng túi không shop?",
        images: [],
        timestampText: "16:13",
        showTime: true,
        reactions: [],
        pageBreakAfter: false,
      },
      {
        id: "ai_msg_4",
        sender: "shop",
        kind: "text",
        text: "Dạ mình chọn đúng chế độ Ẩm trên máy để lực hút phù hợp, kèm dao cắt trượt cắt miệng túi rất tiện ạ.",
        images: [],
        timestampText: "16:15",
        showTime: true,
        reactions: [],
        pageBreakAfter: false,
      },
      {
        id: "ai_msg_5",
        sender: "customer",
        kind: "text",
        text: "Giá hiện tại với bảo hành máy bên shop sao ạ?",
        images: [],
        timestampText: "16:16",
        showTime: true,
        reactions: [],
        pageBreakAfter: false,
      },
      {
        id: "ai_msg_6",
        sender: "shop",
        kind: "text",
        text: "Dạ để em kiểm tra bảng giá và chính sách bảo hành mới nhất rồi nhắn lại chị ngay nhé ạ!",
        images: [],
        timestampText: "16:17",
        showTime: true,
        reactions: [],
        pageBreakAfter: false,
      },
    ].slice(0, count);

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        conversationPatch: {
          customerName: "Chị Thảo",
          shopName: "Bếp Xanh Shop",
          chatTitle: "Chị Thảo",
          chatTitleOverridden: false,
          startTime: "16:10",
        },
        messages,
      }),
    });
  });

  await page.route("**/api/ai/rewrite", async (route) => {
    if (rewriteFailOnce) {
      rewriteFailOnce = false;
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          error: "Giả lập lỗi mạng OpenAI khi viết lại tin.",
          code: "SIMULATED_ERROR",
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        text: "Dạ chị Thảo yên tâm, chế độ Ẩm trên máy BJOB tối ưu riêng cho thực phẩm có nước sốt ạ ✨",
      }),
    });
  });

  console.log("1. Opening app...");
  await page.goto(BASE_URL, { waitUntil: "networkidle" });

  // ================= CA 1: Từ mô tả, chọn dạng seeding & tùy chọn chân thật tới bảng =================
  console.log("Running Ca 1: Từ mô tả tới bảng...");
  // Verify "Chưa nhập sản phẩm" badge, color pickers, and "Hiện avatar" / "Hiện giờ" are removed
  assert.equal(await page.locator('text="Chưa nhập sản phẩm"').count(), 0);
  assert.equal(await page.locator('input[type="color"]').count(), 0);
  assert.equal(await page.locator('text="Hiện avatar"').count(), 0);
  assert.equal(await page.locator('text="Hiện giờ"').count(), 0);

  // Verify uploading a sample seeding image alone enables AI LÀM NỐT
  const refImgPath = path.join(ARTIFACT_OUT_DIR, "ref-sample.png");
  fs.writeFileSync(refImgPath, createSolidPng(120, 200, [60, 130, 210, 255]));
  await page.setInputFiles("#reference-image-input", refImgPath);
  await page.waitForSelector('text="Đã nhận ảnh seeding mẫu"');
  assert.equal(
    await page.locator('button:has-text("AI LÀM NỐT")').isDisabled(),
    false,
    "Uploading a sample seeding image alone must enable AI LÀM NỐT"
  );

  // Verify pasting a link alone enables AI LÀM NỐT
  await page.fill("#product-info-input", "https://example.com/may-hut-chan-khong-bjob");
  assert.equal(
    await page.locator('button:has-text("AI LÀM NỐT")').isDisabled(),
    false,
    "Pasting a product link must enable AI LÀM NỐT"
  );

  await page.fill(
    "#product-info-input",
    "Máy hút chân không BJOB, có chế độ Khô/Ẩm, có dao cắt trượt"
  );

  // Verify branding header & renamed header & 10 seeding types dropdown & 13 realism options
  await page.waitForSelector('h1:has-text("DZ AI AUTO TẠO SEEDING")');
  await page.waitForSelector('p:has-text("Design by Thắng Đại Đế")');
  await page.waitForSelector(
    'button:has-text("Thông tin sản phẩm và dạng seeding mong muốn")'
  );
  const optionCount = await page
    .locator("#seeding-type-select option")
    .count();
  assert.equal(optionCount, 10, "Must provide 10 seeding types");

  const realismCount = await page
    .locator('[data-testid="realism-options-grid"] button[role="checkbox"]')
    .count();
  assert.equal(realismCount, 15, "Must provide 15 realism options");

  await page.selectOption(
    "#seeding-type-select",
    "Từ phân vân trước mua đến tìm được mẫu phù hợp rồi đặt hàng"
  );
  await page.fill(
    "#desired-outline-input",
    "Khách hỏi lực hút rồi chốt đơn giao về Cầu Giấy"
  );

  // Verify removed buttons ("Bảng trống", "Ảnh SP") and removed fields ("Tên shop", "Ngày bắt đầu", "Avatar Shop") are absent
  assert.equal(await page.locator('button:has-text("Bảng trống")').count(), 0);
  assert.equal(await page.locator('button:has-text("Ảnh SP")').count(), 0);
  assert.equal(await page.locator('#shop-name-input').count(), 0);
  assert.equal(await page.locator('#start-date-input').count(), 0);

  // Test mutual exclusion for Viết tắt trong câu (10% -> 15%) and selecting other realism options
  await page.click('button[role="checkbox"]:has-text("Viết tắt trong câu 10% chữ")');
  await page.click('button[role="checkbox"]:has-text("Viết tắt trong câu 15% chữ")');
  await page.click('button[role="checkbox"]:has-text("Thêm emoji")');
  await page.click('button[role="checkbox"]:has-text("Tán ngẫu lại shop")');
  await page.click('button[role="checkbox"]:has-text("Sử dụng 1 số từ teencode")');
  await page.click(
    'button[role="checkbox"]:has-text("Đặt hàng (khách để lại địa chỉ + SĐT)")'
  );

  const genderCount = await page
    .locator("#customer-gender-select option")
    .count();
  assert.equal(genderCount, 7, "Must provide 7 gender options including bac");
  await page.selectOption("#customer-gender-select", "bac");
  await page.fill("#shop-call-name-input", "em Lan ơi");
  // Typing '1' then '5' must not snap '1' to '2' while editing
  await page.click("#message-count-input");
  await page.keyboard.press("Control+A");
  await page.keyboard.type("1");
  assert.equal(await page.inputValue("#message-count-input"), "1");
  await page.keyboard.type("5");
  assert.equal(await page.inputValue("#message-count-input"), "15");
  await page.fill("#message-count-input", "6");
  await page.click('button:has-text("AI LÀM NỐT")');

  await page.waitForSelector('[data-testid="message-row-5"]');
  assert.equal(capturedDialoguePayload?.customerGender, "bac");
  assert.equal(capturedDialoguePayload?.shopCallName, "em Lan ơi");
  assert.equal(
    capturedDialoguePayload?.desiredOutline,
    "Khách hỏi lực hút rồi chốt đơn giao về Cầu Giấy"
  );
  assert.ok(
    typeof capturedDialoguePayload?.referenceImageDataUrl === "string" &&
      capturedDialoguePayload.referenceImageDataUrl.startsWith("data:image/"),
    "Must send referenceImageDataUrl when sample image is uploaded"
  );
  assert.equal(
    capturedDialoguePayload?.product?.freeformDescription,
    "Máy hút chân không BJOB, có chế độ Khô/Ẩm, có dao cắt trượt"
  );
  assert.equal(
    capturedDialoguePayload?.seedingType,
    "Từ phân vân trước mua đến tìm được mẫu phù hợp rồi đặt hàng"
  );
  assert.deepEqual(capturedDialoguePayload?.realismOptions, [
    "Viết tắt trong câu 15% chữ",
    "Thêm emoji",
    "Tán ngẫu lại shop",
    "Sử dụng 1 số từ teencode",
    "Đặt hàng (khách để lại địa chỉ + SĐT)",
  ]);
  assert.equal(capturedDialoguePayload?.messageCount, 6);
  const rowCountCa1 = await page.locator('[data-testid^="message-row-"]').count();
  assert.equal(rowCountCa1, 6, "Table must have 6 generated rows");
  assert.equal(await page.inputValue("#customer-name-input"), "Chị Thảo");

  // Verify quick '+ Tin khách' and '+ Tin shop' buttons next to 'Ngắt khung sau tin này'
  await page.waitForSelector('[data-testid="message-row-0"] button:has-text("Tin shop")');
  await page
    .locator('[data-testid="message-row-0"] button:has-text("Tin khách")')
    .click();
  assert.equal(
    await page.locator('[data-testid^="message-row-"]').count(),
    7,
    "Clicking + Tin khách inside a card must insert a message right below"
  );
  await page
    .locator('[data-testid="message-row-1"] button[title="Xóa dòng"]')
    .click();
  assert.equal(await page.locator('[data-testid^="message-row-"]').count(), 6);
  console.log("  -> Ca 1 PASSED");

  // ================= CA 2: Sửa dữ liệu AI & Xuất ngay không rời ô nhập =================
  console.log("Running Ca 2: Sửa dữ liệu AI & Xuất PNG ngay...");
  await page.fill("#customer-name-input", "Anh Minh Sửa");
  // Flip row 1 sender from Khách to Shop and verify it jumps from Left column to Right column
  const row0BeforeBox = await page
    .locator('[data-testid="message-row-0"]')
    .boundingBox();
  await page
    .locator('[data-testid="message-row-0"] button:text-is("Shop")')
    .click();
  const row0AfterBox = await page
    .locator('[data-testid="message-row-0"]')
    .boundingBox();
  assert.ok(
    row0BeforeBox && row0AfterBox && row0AfterBox.x > row0BeforeBox.x + 150,
    "Switching sender from Khách to Shop must move the card from Left column to Right column"
  );

  // Drag card #3 (index 2, Khách in Left column) to Right column (Shop) via drag handle
  const customerCountBeforeDrag = await page
    .locator('[data-testid="editor-column-customer"] [data-testid^="message-row-"]')
    .count();
  const card5BeforeBox = await page
    .locator('[data-testid="message-row-4"]')
    .boundingBox();
  await page
    .locator('[data-testid="drag-handle-2"]')
    .dragTo(page.locator('[data-testid="editor-column-shop"] > div').first());
  const customerCountAfterDrag = await page
    .locator('[data-testid="editor-column-customer"] [data-testid^="message-row-"]')
    .count();
  assert.equal(
    customerCountAfterDrag,
    customerCountBeforeDrag - 1,
    "Dragging Khách card to Shop column must auto-switch role to Shop and remove it from Left column"
  );
  // Check Left column compacted upward (card #5 moved up into #3's vertical spot!)
  const card5AfterBox = await page
    .locator('[data-testid="message-row-4"]')
    .boundingBox();
  assert.ok(
    card5BeforeBox && card5AfterBox && card5AfterBox.y < card5BeforeBox.y - 100,
    "Remaining Khách cards in Left column must shift upward when a card is dragged to Shop column"
  );
  // Drag #3 back onto #5 (Khách column) so remaining test steps continue with expected roles
  await page
    .locator('[data-testid="drag-handle-2"]')
    .dragTo(page.locator('[data-testid="message-row-4"]'));
  assert.equal(
    await page
      .locator('[data-testid="editor-column-customer"] [data-testid^="message-row-"]')
      .count(),
    customerCountBeforeDrag
  );
  // Edit timestamp of row 1
  await page.fill('input[aria-label="Giờ dòng 1"]', "18:30");
  // Add reaction on row 1 and change ❤️ 1 -> 👍 2
  await page
    .locator('[data-testid="message-row-0"] button:has-text("Cảm xúc")')
    .click();
  await page.selectOption(
    'select[aria-label="Emoji cảm xúc dòng 1"]',
    "👍"
  );
  await page.fill('input[aria-label="Số lượt cảm xúc dòng 1"]', "2");

  // Move row 2 (#2) up to #1
  await page.click('button[aria-label="Di chuyển dòng 2 lên"]');

  // Edit text in row 1 WITHOUT blurring before clicking Export PNG!
  const row1Textarea = page.locator('textarea[aria-label="Nội dung dòng 1"]');
  await row1Textarea.click();
  await row1Textarea.fill("Chào anh Minh Sửa, shop hỗ trợ ngay ạ 🎉");

  // Verify live preview immediately reflects edited text & customer name BEFORE export
  const previewText = await page
    .locator('[data-testid="live-preview-wrapper"]')
    .innerText();
  assert.ok(previewText.includes("Anh Minh Sửa"));
  assert.ok(previewText.includes("Chào anh Minh Sửa, shop hỗ trợ ngay ạ 🎉"));
  assert.ok(previewText.includes("👍"));
  assert.ok(previewText.includes("2"));

  // Click Export PNG immediately while focus is still on textarea
  const [downloadCa2] = await Promise.all([
    page.waitForEvent("download"),
    page.click('[data-testid="export-png-button"]'),
  ]);
  const ca2Path = path.join(ARTIFACT_OUT_DIR, "ca2-double.png");
  await downloadCa2.saveAs(ca2Path);
  const ca2Dims = parsePngDimensions(fs.readFileSync(ca2Path));
  assert.equal(ca2Dims.width, 2160);
  assert.equal(ca2Dims.height, 1920);
  console.log("  -> Ca 2 PASSED (PNG 2160x1920 exported directly from live edit)");

  // ================= CA 3: Tin ảnh như mẫu & Lưu cục bộ =================
  console.log("Running Ca 3: Tin ảnh album 3 ảnh, thay ảnh giữa, tải lại trang...");
  await page.click('button:has-text("Tin Khách")');
  const albumRowIdx = 6; // 7th row (0-indexed 6)
  await page.selectOption(
    `select[aria-label="Loại tin dòng ${albumRowIdx + 1}"]`,
    "album"
  );

  // Verify export validation blocks when placeholders are unfilled!
  await page.click('[data-testid="export-png-button"]');
  await page.waitForSelector('[data-testid="export-validation-errors"]');
  const validationMsg = await page
    .locator('[data-testid="export-validation-errors"]')
    .innerText();
  assert.ok(
    validationMsg.includes(`Dòng ${albumRowIdx + 1}`),
    "Export validation must specify row number for unfilled image slot"
  );

  // Upload 3 images into the album
  await page.setInputFiles(
    `input[aria-label="Tải ảnh cho dòng ${albumRowIdx + 1} ô 1"]`,
    imgLandscapePath
  );
  await page.setInputFiles(
    `input[aria-label="Tải ảnh cho dòng ${albumRowIdx + 1} ô 2"]`,
    imgPortraitPath
  );
  await page.setInputFiles(
    `input[aria-label="Tải ảnh cho dòng ${albumRowIdx + 1} ô 3"]`,
    imgSquarePath
  );

  // Replace the middle image (slot 2)
  await page.setInputFiles(
    `input[aria-label="Tải ảnh cho dòng ${albumRowIdx + 1} ô 2"]`,
    imgReplacementPath
  );

  // Reorder slot 2 -> left (swap with slot 1)
  await page
    .locator(`[data-testid="slot-${albumRowIdx}-1"] button[title="Đưa ảnh sang trái"]`)
    .click();

  // Add ❤️ 1 reaction on album row
  await page
    .locator(`[data-testid="message-row-${albumRowIdx}"] button:has-text("Cảm xúc")`)
    .click();

  // Wait for auto-save to finish ("Đã lưu cục bộ")
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-testid="save-status-badge"]');
    return el && el.textContent && el.textContent.includes("Đã lưu cục bộ");
  });

  // Reload page and verify all 3 album images and reaction persist!
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector(`[data-testid="slot-${albumRowIdx}-2"] img`);
  const albumImgCount = await page
    .locator(`[data-testid="message-row-${albumRowIdx}"] img`)
    .count();
  assert.equal(albumImgCount, 3, "All 3 album images must persist across reload");
  const previewImgsAfterReload = await page
    .locator('[data-testid="live-preview-wrapper"] img')
    .evaluateAll((imgs) =>
      imgs.map((img) => ({
        complete: img.complete,
        naturalWidth: img.naturalWidth,
      }))
    );
  assert.ok(
    previewImgsAfterReload.length >= 3 &&
      previewImgsAfterReload.every((i) => i.complete && i.naturalWidth > 0)
  );
  console.log("  -> Ca 3 PASSED (Album + IndexedDB persistence verified)");

  // ================= CA 4: Chia khung =================
  console.log("Running Ca 4: Chia khung hai cột & ngắt khung chủ động...");
  // Put explicit pageBreakAfter on row 3 (#3 -> index 2)
  const row3Text = await page
    .locator('textarea[aria-label="Nội dung dòng 3"]')
    .inputValue();
  const row4Text = await page
    .locator('textarea[aria-label="Nội dung dòng 4"]')
    .inputValue();

  await page
    .locator('[data-testid="message-row-2"] input[type="checkbox"]')
    .check();

  // Make row 5 very long so conversation spans >2 frames (multiple 2160x1920 pages)
  const longParagraph = Array.from({ length: 42 }, (_, i) =>
    `Đoạn hướng dẫn chi tiết số ${i + 1}: chọn chế độ Khô hoặc Ẩm trước khi đóng miệng túi để bảo quản thực phẩm tươi lâu hơn.`
  ).join("\n");
  await page.fill('textarea[aria-label="Nội dung dòng 5"]', longParagraph);

  // Verify the page break placed row 4 at the top of frame 2 (right column of page 1)
  const canvas0Frames = await page
    .locator('[data-testid="export-page-canvas-0"] > div')
    .evaluateAll((els) => els.map((e) => e.innerText));
  // elements are [leftFrame, divider, rightFrame]
  assert.ok(
    canvas0Frames[0].includes(row3Text),
    "Row 3 must be in frame 0 (left)"
  );
  assert.ok(
    canvas0Frames[2].includes(row4Text),
    "Row 4 immediately after break must start in frame 1 (right)"
  );

  // Verify total pages > 1 and button label "Tải bộ ảnh feedback"
  const exportBtnText = await page
    .locator('[data-testid="export-png-button"]')
    .innerText();
  assert.ok(exportBtnText.includes("Tải bộ ảnh feedback"));
  assert.match(exportBtnText, /2 ảnh|3 ảnh|4 ảnh/);
  console.log(`  -> Ca 4 PASSED (${exportBtnText})`);

  // ================= CA 5: Viết lại và khôi phục =================
  console.log("Running Ca 5: Viết lại tin & khôi phục khi lỗi...");
  await page.fill('textarea[aria-label="Nội dung dòng 1"]', "Dòng 1 giữ nguyên tay");
  await page.fill('textarea[aria-label="Nội dung dòng 3"]', "Dòng 3 giữ nguyên tay");

  // Trigger rewrite on row 2 -> first call fails with 500
  await page
    .locator('[data-testid="message-row-1"] button:has-text("Viết lại tin này")')
    .click();
  await page.waitForSelector(
    '[data-testid="rewrite-modal"]:has-text("Giả lập lỗi mạng OpenAI")'
  );
  const errText = await page.locator('[data-testid="rewrite-modal"]').innerText();
  assert.ok(errText.includes("Giả lập lỗi mạng OpenAI"));

  // Verify row 1 and row 3 remained intact while error occurred
  assert.equal(
    await page.inputValue('textarea[aria-label="Nội dung dòng 1"]'),
    "Dòng 1 giữ nguyên tay"
  );
  assert.equal(
    await page.inputValue('textarea[aria-label="Nội dung dòng 3"]'),
    "Dòng 3 giữ nguyên tay"
  );

  // Retry inside rewrite modal -> succeeds and applies ONLY to row 2
  await page
    .locator('[data-testid="rewrite-modal"] button:has-text("Thử lại")')
    .click();
  await page.waitForSelector(
    '[data-testid="rewrite-modal"] button:has-text("Áp dụng vào tin này"):not([disabled])'
  );
  await page
    .locator('[data-testid="rewrite-modal"] button:has-text("Áp dụng vào tin này")')
    .click();

  assert.equal(
    await page.inputValue('textarea[aria-label="Nội dung dòng 1"]'),
    "Dòng 1 giữ nguyên tay"
  );
  assert.ok(
    (await page.inputValue('textarea[aria-label="Nội dung dòng 2"]')).includes(
      "chế độ Ẩm trên máy BJOB"
    )
  );
  assert.equal(
    await page.inputValue('textarea[aria-label="Nội dung dòng 3"]'),
    "Dòng 3 giữ nguyên tay"
  );
  console.log("  -> Ca 5 PASSED");

  // ================= CA 6: Tệp đầu ra (cả 2 chế độ, tiếng Việt + emoji + avatar trống + ảnh dọc/ngang) =================
  console.log("Running Ca 6: Kiểm tra tệp PNG đầu ra cả 2 chế độ...");
  // Export double mode page 1
  const [dlDouble] = await Promise.all([
    page.waitForEvent("download"),
    page.click('button:has-text("Tải ảnh #1")'),
  ]);
  const ca6DoublePath = path.join(ARTIFACT_OUT_DIR, "ca6-double-01.png");
  await dlDouble.saveAs(ca6DoublePath);
  const dDims = parsePngDimensions(fs.readFileSync(ca6DoublePath));
  assert.equal(dDims.width, 2160);
  assert.equal(dDims.height, 1920);

  // Verify "Hội thoại minh họa" label is removed and NO admin buttons inside export canvas
  const offscreenCanvas0 = page
    .locator('[data-testid="export-page-canvas-0"]')
    .last();
  const canvasHtml = await offscreenCanvas0.innerHTML();
  assert.equal(canvasHtml.includes("Hội thoại minh họa"), false);
  assert.equal(
    await offscreenCanvas0.locator("button").count(),
    0,
    "Export canvas must contain zero admin buttons"
  );

  // Also export the last page in double mode (which contains the 3-image album + ❤️ 1)
  const singlePageButtons = page.locator('button:has-text("Tải ảnh #")');
  const lastPageBtnCount = await singlePageButtons.count();
  if (lastPageBtnCount >= 2) {
    const [dlLastDouble] = await Promise.all([
      page.waitForEvent("download"),
      singlePageButtons.last().click(),
    ]);
    const ca6AlbumPath = path.join(ARTIFACT_OUT_DIR, "ca6-double-album.png");
    await dlLastDouble.saveAs(ca6AlbumPath);
    const aDims = parsePngDimensions(fs.readFileSync(ca6AlbumPath));
    assert.equal(aDims.width, 2160);
    assert.equal(aDims.height, 1920);
  }

  // Verify live preview fits cleanly inside wrapper without right-edge clipping
  const previewBounds = await page.locator('[data-testid="live-preview-wrapper"]').evaluate((el) => {
    const wrapperRect = el.getBoundingClientRect();
    const inner = el.firstElementChild?.getBoundingClientRect();
    return {
      wrapperLeft: wrapperRect.left,
      wrapperRight: wrapperRect.right,
      innerLeft: inner?.left ?? 0,
      innerRight: inner?.right ?? 0,
    };
  });
  assert.ok(
    previewBounds.innerLeft >= previewBounds.wrapperLeft + 10 &&
      previewBounds.innerRight <= previewBounds.wrapperRight - 10,
    `Preview clipped horizontally: ${JSON.stringify(previewBounds)}`
  );

  // Verify font size scales title, icons, and composer; and font family + custom font upload work
  const readFrameMetrics = (el) => {
    const frame = el.firstElementChild;
    const svg = frame?.querySelector("svg");
    const divs = Array.from(frame?.querySelectorAll("div, span") || []);
    const headerTitle = divs.find(
      (d) => d.textContent === "Anh Minh Sửa" && d.children.length === 0
    );
    const composerSpan = divs.find(
      (d) => d.textContent === "Tin nhắn" && d.children.length === 0
    );
    return {
      iconW: Number(svg?.getAttribute("width") || 0),
      titlePx: headerTitle ? parseFloat(getComputedStyle(headerTitle).fontSize) : 0,
      composerPx: composerSpan ? parseFloat(getComputedStyle(composerSpan).fontSize) : 0,
    };
  };
  const metricsAtDefault = await offscreenCanvas0.evaluate(readFrameMetrics);
  await page.locator("#font-size-range").fill("40");
  await page.locator("#font-size-range").dispatchEvent("change");
  const metricsAt40 = await offscreenCanvas0.evaluate(readFrameMetrics);
  assert.ok(
    metricsAt40.iconW > metricsAtDefault.iconW &&
      metricsAt40.titlePx > metricsAtDefault.titlePx &&
      metricsAt40.composerPx > metricsAtDefault.composerPx,
    `Font size slider must scale header title, icons, and composer: ${JSON.stringify({ metricsAtDefault, metricsAt40 })}`
  );

  await page.selectOption("#font-family-select", "iOS (SF Pro / SF UI)");
  const iosFontCss = await offscreenCanvas0.evaluate((el) => {
    return el.firstElementChild?.style.fontFamily || "";
  });
  assert.ok(
    iosFontCss.includes("SF Pro Text") &&
      iosFontCss.includes("SF Pro Display") &&
      iosFontCss.includes("SF UI Text") &&
      iosFontCss.includes("SF UI Display"),
    `Expected iOS SF font stack in ${iosFontCss}`
  );

  await page.selectOption("#font-family-select", "Roboto");
  const androidFontCss = await offscreenCanvas0.evaluate((el) => {
    return el.firstElementChild?.style.fontFamily || "";
  });
  assert.ok(androidFontCss.includes("Roboto"), `Expected Roboto in ${androidFontCss}`);

  await page.selectOption("#font-family-select", "Montserrat");
  const selectedFontCss = await offscreenCanvas0.evaluate((el) => {
    return el.firstElementChild?.style.fontFamily || "";
  });
  assert.ok(selectedFontCss.includes("Montserrat"), `Expected Montserrat in ${selectedFontCss}`);

  const woffSrc = path.join(
    process.cwd(),
    "node_modules",
    "@fontsource",
    "roboto",
    "files",
    "roboto-vietnamese-400-normal.woff2"
  );
  if (fs.existsSync(woffSrc)) {
    const customWoffPath = path.join(ARTIFACT_OUT_DIR, "MyCustomBrand.woff2");
    fs.copyFileSync(woffSrc, customWoffPath);
    await page.setInputFiles("#custom-font-upload-input", customWoffPath);
    await page.waitForFunction(() => {
      const style = document.getElementById("dz-custom-fonts-style");
      return Boolean(style && style.textContent?.includes("MyCustomBrand"));
    });
    assert.equal(await page.inputValue("#font-family-select"), "MyCustomBrand");
  }

  // Switch to Single vertical mode (1080 x 1920)
  await page.click('button:has-text("Một khung dọc")');
  const [dlSingle] = await Promise.all([
    page.waitForEvent("download"),
    page.click('button:has-text("Tải ảnh #1")'),
  ]);
  const ca6SinglePath = path.join(ARTIFACT_OUT_DIR, "ca6-single-01.png");
  await dlSingle.saveAs(ca6SinglePath);
  const sDims = parsePngDimensions(fs.readFileSync(ca6SinglePath));
  assert.equal(sDims.width, 1080);
  assert.equal(sDims.height, 1920);

  // Also test Mobile viewports ("Chỉnh sửa" & "Xem trước" tabs preserve state)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('header button:has-text("Xem trước")').click();
  await page.waitForSelector('[data-testid="live-preview-wrapper"]');
  await page.click('button:has-text("Chỉnh sửa (")');
  assert.equal(
    await page.inputValue('textarea[aria-label="Nội dung dòng 1"]'),
    "Dòng 1 giữ nguyên tay"
  );

  assert.equal(consoleErrors.length, 0, `Unexpected page errors: ${consoleErrors.join("; ")}`);

  await browser.close();
  console.log("ALL 6 ACCEPTANCE CASES PASSED!");
}

main().catch((err) => {
  console.error("ACCEPTANCE TEST FAILED:", err);
  process.exit(1);
});
