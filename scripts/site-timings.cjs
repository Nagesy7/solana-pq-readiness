// Playwright 1.66 uses <file hash>-<test hash>. Group by the first half
// without emitting paths, titles, errors, annotations or attachments.
const limit = 2048;
const integer = Number.isSafeInteger;

module.exports = class SiteTimings {
  rows = [];
  omitted = 0;

  onTestEnd({ id }, { duration, retry, workerIndex }) {
    if (
      this.rows.length >= limit ||
      typeof id !== "string" ||
      !/^[a-f0-9]{20}-[a-f0-9]{20}$/.test(id) ||
      !integer(duration) || duration < 0 ||
      !integer(retry) || retry < 0 ||
      !integer(workerIndex) || workerIndex < -1
    ) {
      this.omitted++;
      return;
    }
    this.rows.push(`site-ms ${id} ${duration} ${retry} ${workerIndex}`);
  }

  onEnd() {
    // One bounded write after the dot reporter. Never return a status override.
    process.stdout.write(
      `\nsite-ms id duration_ms retry worker_index\n${this.rows.join("\n")}\n` +
      `site-ms rows=${this.rows.length} omitted=${this.omitted}\n`,
    );
  }
};
