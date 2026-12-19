// Compatibility for bookmarks from the previous planner. No standalone runtime.
const section = location.hash.startsWith('#/') ? location.hash.slice(2) : '';
location.replace('/planning/jki-dyeing' + (section ? '/' + section : ''));
