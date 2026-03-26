function isWavBuffer(buffer) {
  return (
    Buffer.isBuffer(buffer) &&
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WAVE'
  );
}

function assertWavBuffer(buffer) {
  if (!isWavBuffer(buffer)) {
    const error = new Error('Invalid WAV audio file');
    error.statusCode = 422;
    throw error;
  }
}

module.exports = { isWavBuffer, assertWavBuffer };
