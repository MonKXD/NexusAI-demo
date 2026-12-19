// Words and small choices that differ between Windows and Mac. Kept apart so they can be tested without Electron.
function labels(platform) {
  const mac = platform === 'darwin';
  return {
    where: mac ? 'the menu bar (top-right icons)' : 'the tray (bottom-right icons)',
    startLabel: mac ? 'Start at login' : 'Start with Windows',
    trayIconSize: mac ? 18 : 32, // the menu bar wants a small icon
    template: mac, // a Mac template image follows light and dark menu bars
    canBalloon: !mac, // Windows balloons; on Mac a normal notification is used instead
  };
}
module.exports = { labels };
