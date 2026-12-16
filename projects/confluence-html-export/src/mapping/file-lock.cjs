const fs = require("node:fs");

function clearStaleLock(lockPath) {
  try {
    const original = fs.statSync(lockPath);
    const pidText = fs.readFileSync(lockPath, "utf8").trim();
    const pid = Number(pidText);
    // Процесс мог создать файл и ещё не записать PID.
    if (!/^[1-9]\d*$/.test(pidText) || !Number.isSafeInteger(pid) || pid > 2147483647) {
      throw new Error("Блокировка ещё не готова; повторите команду через несколько секунд");
    }
    try {
      process.kill(pid, 0);
    } catch (processError) {
      // При EPERM процесс может быть активен.
      if (processError.code !== "ESRCH")
        throw new Error(`Для конфига уже выполняется синхронизация/миграция (PID ${pid})`, {
          cause: processError,
        });
      const current = fs.statSync(lockPath);
      if (
        current.dev === original.dev &&
        current.ino === original.ino &&
        fs.readFileSync(lockPath, "utf8").trim() === pidText
      ) {
        fs.unlinkSync(lockPath);
      }

      return;
    }
    throw new Error(`Для конфига уже выполняется синхронизация/миграция (PID ${pid})`);
  } catch (lockError) {
    if (lockError.code === "ENOENT") return;
    throw lockError;
  }
}

function ownLock(lockPath, fd) {
  const owned = fs.fstatSync(fd);
  const removeOwned = () => {
    try {
      const current = fs.statSync(lockPath);
      if (current.dev === owned.dev && current.ino === owned.ino) fs.unlinkSync(lockPath);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  };
  try {
    fs.writeFileSync(fd, String(process.pid));
  } catch (error) {
    try {
      removeOwned();
    } finally {
      fs.closeSync(fd);
    }
    throw error;
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    try {
      removeOwned();
    } finally {
      fs.closeSync(fd);
    }
  };
}

function acquireRunLock(configPath) {
  const lockPath = configPath + ".sync.lock";
  for (let attempt = 0; attempt < 3; attempt++) {
    let fd;
    try {
      fd = fs.openSync(lockPath, "wx", 0o600);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;

      clearStaleLock(lockPath);
      continue;
    }
    return ownLock(lockPath, fd);
  }
  throw new Error("Блокировка изменилась во время запуска; повторите команду");
}

module.exports = { acquireRunLock };
