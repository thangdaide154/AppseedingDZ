const fs = require("node:fs");

if (process.platform === "win32") {
  // On Windows exFAT drives, libuv/Node returns EISDIR instead of EINVAL
  // when fs.readlink* is called on a regular file (e.g., by webpack/nft).
  function normalizeEisdirToEinval(err) {
    if (err && err.code === "EISDIR") {
      err.code = "EINVAL";
      err.errno = -4071;
    }
    return err;
  }

  const origReadlink = fs.readlink;
  fs.readlink = function patchedReadlink(path, options, callback) {
    if (typeof options === "function") {
      callback = options;
      return origReadlink.call(fs, path, (err, linkString) => {
        callback(normalizeEisdirToEinval(err), linkString);
      });
    }
    return origReadlink.call(fs, path, options, (err, linkString) => {
      callback(normalizeEisdirToEinval(err), linkString);
    });
  };

  const origReadlinkSync = fs.readlinkSync;
  fs.readlinkSync = function patchedReadlinkSync(path, options) {
    try {
      return origReadlinkSync.call(fs, path, options);
    } catch (err) {
      throw normalizeEisdirToEinval(err);
    }
  };

  if (fs.promises && typeof fs.promises.readlink === "function") {
    const origPromisesReadlink = fs.promises.readlink;
    fs.promises.readlink = async function patchedPromisesReadlink(path, options) {
      try {
        return await origPromisesReadlink.call(fs.promises, path, options);
      } catch (err) {
        throw normalizeEisdirToEinval(err);
      }
    };
  }
}
