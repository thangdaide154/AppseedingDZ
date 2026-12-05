import assert from "node:assert/strict";

const BASE_URL = process.env.APP_URL || "http://127.0.0.1:3000";

async function main() {
  // 1. /api/ai/status must never leak OPENAI_API_KEY
  const statusRes = await fetch(`${BASE_URL}/api/ai/status`);
  assert.equal(statusRes.status, 200);
  const statusJson = await statusRes.json();
  assert.equal(typeof statusJson.configured, "boolean");
  assert.equal(typeof statusJson.model, "string");
  assert.ok(!JSON.stringify(statusJson).includes("sk-"));

  // 2. /api/ai/ideas validation: reject missing product name or facts
  const badIdeaRes = await fetch(`${BASE_URL}/api/ai/ideas`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      product: { productName: "Máy hút chân không", facts: [""], freeformDescription: "" },
    }),
  });
  assert.equal(badIdeaRes.status, 400);
  const badIdeaJson = await badIdeaRes.json();
  assert.equal(badIdeaJson.code, "VALIDATION_ERROR");

  // 3. /api/ai/ideas when key is not configured returns MISSING_OPENAI_KEY cleanly in Vietnamese
  if (!statusJson.configured) {
    const missingKeyRes = await fetch(`${BASE_URL}/api/ai/ideas`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product: {
          productName: "Máy hút chân không BJOB",
          facts: ["có chế độ Khô/Ẩm"],
        },
      }),
    });
    assert.equal(missingKeyRes.status, 400);
    const missingKeyJson = await missingKeyRes.json();
    assert.equal(missingKeyJson.code, "MISSING_OPENAI_KEY");
    assert.ok(missingKeyJson.error.includes("OPENAI_API_KEY"));
  }

  // 4. /api/ai/dialogue validation: reject invalid messageCount
  const badDialogueRes = await fetch(`${BASE_URL}/api/ai/dialogue`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      product: { productName: "SP", facts: ["A"] },
      seedingType: "Phản hồi sau sử dụng và cảm ơn shop",
      realismOptions: ["Ngắt một ý thành hai tin"],
      messageCount: 99,
      availableImages: [],
    }),
  });
  assert.equal(badDialogueRes.status, 400);

  console.log("API CONTRACT TESTS PASSED!");
}

main().catch((err) => {
  console.error("API CONTRACT TEST FAILED:", err);
  process.exit(1);
});
