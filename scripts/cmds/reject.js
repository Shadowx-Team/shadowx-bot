const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");
const FALLBACK_TOKEN = "6628568379%7Cc1e620fa708a1d5696fb991c1bde5662";
module.exports = {
  config: {
    name: "reject",
    version: "1.0.8",
    author: "Fahad Islam",
    countDown: 5,
    role: 0,
    shortDescription: "i reject you",
    longDescription: "Same-gender (male x male or female x female) is strictly not allowed.",
    category: "love",
    guide: {
      en: "{p}reject [@tag]"
    }
  },
  onStart: async function ({ api, event, usersData }) {
    const { threadID, messageID, senderID, mentions } = event;
    const getActiveToken = async () => {
      const envToken =
        process.env.FB_ACCESS_TOKEN ||
        process.env.FACEBOOK_TOKEN ||
        process.env.ACCESS_TOKEN ||
        global?.GoatBot?.config?.fbToken ||
        global?.config?.fbToken;
      if (envToken && typeof envToken === "string" && envToken.trim().length > 10) {
        return encodeURIComponent(envToken.trim());
      }
      if (typeof api.getAccessToken === "function") {
        try {
          const t = await api.getAccessToken();
          if (t && typeof t === "string" && t.trim().length > 10) {
            return encodeURIComponent(t.trim());
          }
        } catch (_) {}
      }
      return FALLBACK_TOKEN;
    };
    const normalizeGender = (val) => {
      if (val === 1 || val === "1") return "FEMALE";
      if (val === 2 || val === "2") return "MALE";
      if (typeof val === "string") {
        const upper = val.trim().toUpperCase();
        if (upper === "FEMALE" || upper === "F") return "FEMALE";
        if (upper === "MALE" || upper === "M") return "MALE";
      }
      return "UNKNOWN";
    };
    const fetchUserInfoSafe = async (userID) => {
      try {
        const info = await api.getUserInfo(userID);
        return info?.[userID] || info?.get?.(userID) || null;
      } catch (_) {
        return null;
      }
    };
    const resolveGender = async (userID, apiUserInfo) => {
      try {
        const uData = await usersData.get(userID);
        const fromDb = normalizeGender(uData?.gender);
        if (fromDb !== "UNKNOWN") return fromDb;
      } catch (e) {
        console.error("usersData gender error:", e.message);
      }
      const fromApi = normalizeGender(apiUserInfo?.gender);
      if (fromApi !== "UNKNOWN") return fromApi;
      return "UNKNOWN";
    };
    const resolveName = async (userID, apiUserInfo, fallback) => {
      try {
        const uData = await usersData.get(userID);
        if (uData?.name) return uData.name;
      } catch (_) {}

      if (apiUserInfo?.name) return apiUserInfo.name;
      return fallback;
    };
    const downloadImageBuffer = async (url) => {
      const res = await axios.get(url, {
        responseType: "arraybuffer",
        timeout: 9000,
        maxRedirects: 5,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          "Accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8"
        }
      });
      return Buffer.from(res.data);
    };
    const fetchAvatar = async (userID, token, apiUserInfo) => {
      const candidates = [];
      const sessionPic =
        apiUserInfo?.thumbSrc ||
        apiUserInfo?.profilePic ||
        apiUserInfo?.avatar ||
        apiUserInfo?.picture;
      if (typeof sessionPic === "string" && sessionPic.startsWith("http")) {
        candidates.push(sessionPic);
      }
      if (token) {
        candidates.push(
          `https://graph.facebook.com/${userID}/picture?width=720&height=720&access_token=${token}`,
          `https://graph.facebook.com/${userID}/picture?type=large&access_token=${token}`
        );
      }
      candidates.push(
        `https://graph.facebook.com/${userID}/picture?width=720&height=720&redirect=true`,
        `https://graph.facebook.com/${userID}/picture?type=large`
      );
      for (const url of candidates) {
        try {
          const buf = await downloadImageBuffer(url);
          if (buf && buf.length > 700) {
            return await loadImage(buf);
          }
        } catch (_) {}
      }

      const fallbackBuf = await downloadImageBuffer("https://i.imgur.com/6E294T4.png");
      return await loadImage(fallbackBuf);
    };
    const fetchBg = async (url) => {
      const buf = await downloadImageBuffer(url);
      return await loadImage(buf);
    };
    const mentionedIDs = Object.keys(mentions || {});
    if (mentionedIDs.length === 0) {
      return api.sendMessage(
        "⚠️ Please tag a user to use this command!\nExample: reject @user",
        threadID,
        messageID
      );
    }
    const targetID = mentionedIDs[0];
    if (String(senderID) === String(targetID)) {
      return api.sendMessage(
        "❌ You cannot use this command on yourself!",
        threadID,
        messageID
      );
    }
    const [senderInfo, targetInfo, token] = await Promise.all([
      fetchUserInfoSafe(senderID),
      fetchUserInfoSafe(targetID),
      getActiveToken()
    ]);
    const senderGender = await resolveGender(senderID, senderInfo);
    const targetGender = await resolveGender(targetID, targetInfo);
    if (
      (senderGender === "MALE" && targetGender === "MALE") ||
      (senderGender === "FEMALE" && targetGender === "FEMALE")
    ) {
      return api.sendMessage(
        "❌ Same-gender pairing is strictly NOT allowed!\n\n• Only Female × Male is allowed.",
        threadID,
        messageID
      );
    }
    if (senderGender === "UNKNOWN" || targetGender === "UNKNOWN") {
      return api.sendMessage(
        "❌ Could not verify gender for one or both profiles. Make sure gender is visible/stored in bot user data or Facebook profile.",
        threadID,
        messageID
      );
    }
    const femaleID = senderGender === "FEMALE" ? senderID : targetID;
    const maleID = senderGender === "MALE" ? senderID : targetID;
    const femaleInfo = senderGender === "FEMALE" ? senderInfo : targetInfo;
    const maleInfo = senderGender === "MALE" ? senderInfo : targetInfo;
    const cacheDir = path.join(__dirname, "cache");
    const cachePath = path.join(cacheDir, `reject_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.png`);
    try {
      const bgImgUrl = "https://raw.githubusercontent.com/faahhdev12/cmdstore/refs/heads/main/Image/love/reject.jpeg";
      const [bgImg, femaleAvatar, maleAvatar, femaleName, maleName] = await Promise.all([
        fetchBg(bgImgUrl),
        fetchAvatar(femaleID, token, femaleInfo),
        fetchAvatar(maleID, token, maleInfo),
        resolveName(femaleID, femaleInfo, "Female"),
        resolveName(maleID, maleInfo, "Male")
      ]);
      const canvas = createCanvas(bgImg.width, bgImg.height);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(bgImg, 0, 0, canvas.width, canvas.height);
      const drawCircularAvatar = (img, x, y, radius) => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2, true);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(img, x - radius, y - radius, radius * 2, radius * 2);
        ctx.restore();
      };
      const scaleX = canvas.width / 720;
      const scaleY = canvas.height / 720;
      drawCircularAvatar(femaleAvatar, 188 * scaleX, 246 * scaleY, 45 * scaleX);
      drawCircularAvatar(maleAvatar, 638 * scaleX, 296 * scaleY, 38 * scaleX);
      await fs.ensureDir(cacheDir);
      await fs.writeFile(cachePath, canvas.toBuffer("image/png"));
      await api.sendMessage(
        {
          body: `💔 ${femaleName} 🖕 i reject you ${maleName}`,
          attachment: fs.createReadStream(cachePath)
        },
        threadID,
        messageID
      );
    } catch (err) {
      console.error("reject Command Error:", err);
      await api.sendMessage(
        `❌ Error: ${err.message || "Failed to process image"}`,
        threadID,
        messageID
      );
    } finally {
      try {
        if (await fs.pathExists(cachePath)) {
          await fs.remove(cachePath);
        }
      } catch (_) {}
    }
  }
};
