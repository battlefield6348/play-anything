require('./write-marker.cjs').writeMarker('ts-plugin');

module.exports = () => ({ create: (info) => info.languageService });
