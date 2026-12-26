"use strict";
// The demo videos. This is the only place that holds a video address or a chapter time.
// A link in the page names what it wants in the attribute data-video:
//   "logic"                  the video itself
//   "signal:export-button"   the video, started at that chapter
//   "playlist"               the playlist with every video
//   "signal|playlist"        the first of these that has an address
// A link whose video has no address yet, or whose chapter has no time yet, is hidden. So a new video is one new line here.
const Videos = (() => {
  const LIST = {
    playlist: { url: "https://www.youtube.com/playlist?list=PLLFEwzBpo63Y" },
    logic: { url: "https://youtu.be/vI8tM4j3IEM" },                       // Logic test, version 1.0
    signal: { url: "https://youtu.be/d6A-V1NscoA",                                                    // Signal test, version 2.0
      chapters: { "smart-reduction": "1:09", "export-button": "2:55", "test-report": "4:52", report: "5:50" } },   // start times, minutes:seconds
    plugin: { url: "https://youtu.be/JGQKCvbzDqU" },                      // IEC 61850-90-30 and 7-6, OpenSCD plugin, version 2.1
  };
  const seconds = (time) => String(time).split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
  // The address for one name, or "" when it is not known yet.
  function address(name) {
    const [video, chapter] = name.split(":"), entry = LIST[video];
    if (!entry || !entry.url) return "";
    if (!chapter) return entry.url;
    const time = entry.chapters && entry.chapters[chapter];
    if (!time || !Number.isInteger(seconds(time))) return "";          // no time yet, or a time that cannot be read: no link
    return time ? entry.url + (entry.url.includes("?") ? "&" : "?") + "t=" + seconds(time) : "";
  }
  const first = (names) => names.split("|").map(address).find(Boolean) || "";
  // Sets the address of every video link in the page, and hides the links that have none.
  function apply(root) {
    for (const link of (root || document).querySelectorAll("a[data-video]")) {
      const url = first(link.dataset.video);
      link.hidden = !url;
      if (url) { link.href = url; link.target = "_blank"; link.rel = "noopener"; } else link.removeAttribute("href");
    }
  }
  return { LIST, address, first, apply, seconds };
})();
if (typeof module !== "undefined") module.exports = Videos;
