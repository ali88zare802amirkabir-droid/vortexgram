'use strict';

// لایهٔ واحد دسترسی‌های محصول (entitlements) برای VortexGram.
//
// PREMIUM_FOR_ALL به‌طور پیش‌فرض true است: هر حساب ثبت‌شده مجموعهٔ کامل
// دسترسی‌ها (همان سطح «پرمیوم» قدیمی) را بدون پرداخت و بدون نشان دریافت می‌کند.
// با PREMIUM_FOR_ALL=false رفتار قدیمیِ per-user `isPremium` برمی‌گردد تا
// استقرارها و تست‌های موجود بتوانند آن حالت را انتخاب کنند.

const FREE_ENTITLEMENTS = Object.freeze({
  uploadMB: 30,
  bioMax: 70,
  ownedGroupsMax: 2,
  msgMax: 700,
  pinnedChatsMax: 5,
  foldersMax: 5,
  reactionsPerMsg: 1,
  customEmoji: false,
  nameColor: false,
  profileColor: false,
  emojiStatus: false,
  allSkinsUnlocked: false,
  aiDailyBoost: 1,
});

const PREMIUM_ENTITLEMENTS = Object.freeze({
  uploadMB: 100,
  bioMax: 200,
  ownedGroupsMax: 10,
  msgMax: 4000,
  pinnedChatsMax: 10,
  foldersMax: 10,
  reactionsPerMsg: 3,
  customEmoji: true,
  nameColor: true,
  profileColor: true,
  emojiStatus: true,
  allSkinsUnlocked: true,
  aiDailyBoost: 4,
});

/** true است مگر PREMIUM_FOR_ALL صریحاً false/0/no/off باشد. خالی = true. */
function premiumForAll(env = process.env) {
  const raw = env && env.PREMIUM_FOR_ALL;
  if (raw === undefined || raw === null || String(raw).trim() === '') return true;
  const v = String(raw).trim().toLowerCase();
  return !(v === 'false' || v === '0' || v === 'no' || v === 'off');
}

/** آیا این حساب روی سطح کامل (پرمیوم) است؟ */
function isPremiumTier(user, env = process.env) {
  if (premiumForAll(env)) return true;
  return !!(user && user.isPremium);
}

/**
 * شیء کامل دسترسی‌های یک کاربر. همیشه یک شیء تازه برمی‌گرداند تا فراخوان‌ها
 * بتوانند آن را در پاسخ API بگذارند بدون این‌که جدول‌های مشترک تغییر کنند.
 */
function getEntitlements(user, env = process.env) {
  const base = isPremiumTier(user, env) ? PREMIUM_ENTITLEMENTS : FREE_ENTITLEMENTS;
  return Object.assign({}, base);
}

/**
 * سقف سراسری برای limit.fileSize در multer. سقف هر کاربر بعد از آپلود با
 * getEntitlements(user).uploadMB بررسی می‌شود.
 */
function maxUploadMB() {
  return Math.max(FREE_ENTITLEMENTS.uploadMB, PREMIUM_ENTITLEMENTS.uploadMB);
}

module.exports = {
  premiumForAll,
  isPremiumTier,
  getEntitlements,
  maxUploadMB,
  FREE_ENTITLEMENTS,
  PREMIUM_ENTITLEMENTS,
};
