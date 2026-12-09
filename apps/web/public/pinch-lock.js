/* Blocks iOS Safari's pinch gesture (it ignores user-scalable=no). Scrolling, taps and text selection are untouched. */
document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
document.addEventListener('gesturechange', function (e) { e.preventDefault(); });
