import { expect, test } from "@playwright/test";

test("login route renders role-scoped workspace form", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in to your practice" })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(page.getByTestId("login-form")).toHaveAttribute("action", "/api/auth/login");
});
