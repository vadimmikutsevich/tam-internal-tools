const fs = require("node:fs");
const { randomUUID } = require("node:crypto");

function saveDocument(configPath, original, next) {
  const lockPath = configPath + ".lock";
  let lock;
  let temp;
  try {
    lock = fs.openSync(lockPath, "wx", 0o600);
    if (fs.readFileSync(configPath, "utf8") !== original)
      throw new Error("Конфиг изменён другим процессом; повторите запуск");
    if (next === original) return;
    try {
      fs.writeFileSync(configPath + ".bak", original, { flag: "wx", mode: 0o600 });
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
    temp = configPath + `.${randomUUID()}.tmp`;
    const fd = fs.openSync(temp, "wx", fs.statSync(configPath).mode & 0o777);
    try {
      fs.writeFileSync(fd, next);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temp, configPath);
  } finally {
    if (temp && fs.existsSync(temp)) fs.unlinkSync(temp);
    if (lock !== undefined) {
      fs.closeSync(lock);
      fs.unlinkSync(lockPath);
    }
  }
}

module.exports = { saveDocument };
