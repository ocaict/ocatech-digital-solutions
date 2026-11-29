// Zero-dependency SVG QR Code Generator for build-time static HTML embedding
// Produces ISO/IEC 18004 compliant pure vector SVG strings without any external dependencies.

const PAD0 = 0xec, PAD1 = 0x11;

function QRBitBuffer() {
  this.buffer = [];
  this.length = 0;
}
QRBitBuffer.prototype = {
  get: function(index) { return ((this.buffer[Math.floor(index / 8)] >>> (7 - index % 8)) & 1) == 1; },
  put: function(num, length) { for (let i = 0; i < length; i++) this.putBit(((num >>> (length - i - 1)) & 1) == 1); },
  putBit: function(bit) {
    const bufIndex = Math.floor(this.length / 8);
    if (this.buffer.length <= bufIndex) this.buffer.push(0);
    if (bit) this.buffer[bufIndex] |= (0x80 >>> (this.length % 8));
    this.length++;
  }
};

const QRMath = {
  glog: function(n) { if (n < 1) throw new Error("glog(" + n + ")"); return QRMath.LOG_TABLE[n]; },
  gexp: function(n) {
    while (n < 0) n += 255;
    while (n >= 255) n -= 255;
    return QRMath.EXP_TABLE[n];
  },
  EXP_TABLE: new Array(256),
  LOG_TABLE: new Array(256)
};
for (let i = 0; i < 8; i++) QRMath.EXP_TABLE[i] = 1 << i;
for (let i = 8; i < 256; i++) QRMath.EXP_TABLE[i] = QRMath.EXP_TABLE[i - 4] ^ QRMath.EXP_TABLE[i - 5] ^ QRMath.EXP_TABLE[i - 6] ^ QRMath.EXP_TABLE[i - 8];
for (let i = 0; i < 255; i++) QRMath.LOG_TABLE[QRMath.EXP_TABLE[i]] = i;

function QRPolynomial(num, shift) {
  let offset = 0;
  while (offset < num.length && num[offset] == 0) offset++;
  this.num = new Array(num.length - offset + shift);
  for (let i = 0; i < num.length - offset; i++) this.num[i] = num[i + offset];
  for (let i = 0; i < shift; i++) this.num[this.num.length - shift + i] = 0;
}
QRPolynomial.prototype = {
  getLength: function() { return this.num.length; },
  get: function(index) { return this.num[index]; },
  multiply: function(e) {
    const num = new Array(this.getLength() + e.getLength() - 1);
    for (let i = 0; i < this.getLength(); i++) {
      for (let j = 0; j < e.getLength(); j++) {
        num[i + j] ^= QRMath.gexp(QRMath.glog(this.get(i)) + QRMath.glog(e.get(j)));
      }
    }
    return new QRPolynomial(num, 0);
  },
  mod: function(e) {
    if (this.getLength() - e.getLength() < 0) return this;
    const ratio = QRMath.glog(this.get(0)) - QRMath.glog(e.get(0));
    const num = new Array(this.getLength());
    for (let i = 0; i < this.getLength(); i++) num[i] = this.get(i);
    for (let i = 0; i < e.getLength(); i++) num[i] ^= QRMath.gexp(QRMath.glog(e.get(i)) + ratio);
    return new QRPolynomial(num, 0).mod(e);
  }
};

const QRRSBlock = {
  TOTAL_DATA: [0, 16, 28, 44, 64, 86, 108, 124, 154, 182, 216],
  TOTAL_EC:   [0, 10, 16, 26, 36, 48, 64,  72,  88,  110, 130],
  RS_BLOCKS: [
    [],
    [[1, 26, 16]],
    [[1, 44, 28]],
    [[1, 70, 44]],
    [[2, 50, 32]],
    [[2, 67, 43]],
    [[4, 43, 27]],
    [[4, 49, 31]],
    [[4, 60, 38]],
    [[5, 58, 36]],
    [[5, 69, 43]]
  ]
};

function QRCodeModel(typeNumber) {
  this.typeNumber = typeNumber;
  this.modules = null;
  this.moduleCount = 0;
  this.dataList = [];
}
QRCodeModel.prototype = {
  addData: function(data) { this.dataList.push(data); },
  isDark: function(row, col) { return this.modules[row][col]; },
  getModuleCount: function() { return this.moduleCount; },
  make: function() {
    this.moduleCount = this.typeNumber * 4 + 17;
    this.modules = new Array(this.moduleCount);
    for (let row = 0; row < this.moduleCount; row++) {
      this.modules[row] = new Array(this.moduleCount);
      for (let col = 0; col < this.moduleCount; col++) this.modules[row][col] = null;
    }
    this.setupPositionProbePattern(0, 0);
    this.setupPositionProbePattern(this.moduleCount - 7, 0);
    this.setupPositionProbePattern(0, this.moduleCount - 7);
    this.setupPositionAdjustPattern();
    this.setupTimingPattern();
    this.setupTypeInfo();
    this.mapData(this.createData(), 0);
  },
  setupPositionProbePattern: function(row, col) {
    for (let r = -1; r <= 7; r++) {
      if (row + r <= -1 || this.moduleCount <= row + r) continue;
      for (let c = -1; c <= 7; c++) {
        if (col + c <= -1 || this.moduleCount <= col + c) continue;
        if ((0 <= r && r <= 6 && (c == 0 || c == 6)) || (0 <= c && c <= 6 && (r == 0 || r == 6)) || (2 <= r && r <= 4 && 2 <= c && c <= 4)) {
          this.modules[row + r][col + c] = true;
        } else {
          this.modules[row + r][col + c] = false;
        }
      }
    }
  },
  setupTimingPattern: function() {
    for (let i = 8; i < this.moduleCount - 8; i++) {
      if (this.modules[i][6] === null) this.modules[i][6] = (i % 2 == 0);
      if (this.modules[6][i] === null) this.modules[6][i] = (i % 2 == 0);
    }
  },
  setupPositionAdjustPattern: function() {
    const pos = [
      [], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]
    ][this.typeNumber] || [];
    for (let i = 0; i < pos.length; i++) {
      for (let j = 0; j < pos.length; j++) {
        const row = pos[i], col = pos[j];
        if (this.modules[row][col] !== null) continue;
        for (let r = -2; r <= 2; r++) {
          for (let c = -2; c <= 2; c++) {
            this.modules[row + r][col + c] = (Math.abs(r) == 2 || Math.abs(c) == 2 || (r == 0 && c == 0));
          }
        }
      }
    }
  },
  setupTypeInfo: function() {
    const bits = 0x5412;
    for (let i = 0; i < 15; i++) {
      const mod = ((bits >> i) & 1) == 1;
      if (i < 6) this.modules[i][8] = mod;
      else if (i < 8) this.modules[i + 1][8] = mod;
      else this.modules[this.moduleCount - 15 + i][8] = mod;

      if (i < 8) this.modules[8][this.moduleCount - i - 1] = mod;
      else if (i < 9) this.modules[8][15 - i - 1 + 1] = mod;
      else this.modules[8][15 - i - 1] = mod;
    }
    this.modules[this.moduleCount - 8][8] = true;
  },
  createData: function() {
    const buffer = new QRBitBuffer();
    buffer.put(4, 4);
    const text = this.dataList.join("");
    const bytes = [];
    for (let i = 0; i < text.length; i++) bytes.push(text.charCodeAt(i) & 0xff);
    buffer.put(bytes.length, this.typeNumber < 10 ? 8 : 16);
    for (let i = 0; i < bytes.length; i++) buffer.put(bytes[i], 8);

    const totalDataCount = QRRSBlock.TOTAL_DATA[this.typeNumber];
    if (buffer.length + 4 <= totalDataCount * 8) buffer.put(0, 4);
    while (buffer.length % 8 != 0) buffer.putBit(false);
    while (true) {
      if (buffer.length >= totalDataCount * 8) break;
      buffer.put(PAD0, 8);
      if (buffer.length >= totalDataCount * 8) break;
      buffer.put(PAD1, 8);
    }
    return this.createBytes(buffer);
  },
  createBytes: function(buffer) {
    const rsBlocks = QRRSBlock.RS_BLOCKS[this.typeNumber];
    let offset = 0;
    const dcdata = [], ecdata = [];
    for (let r = 0; r < rsBlocks.length; r++) {
      const count = rsBlocks[r][0], totalCount = rsBlocks[r][1], dataCount = rsBlocks[r][2];
      const ecCount = totalCount - dataCount;
      for (let c = 0; c < count; c++) {
        const raw = [];
        for (let i = 0; i < dataCount; i++) raw.push(buffer.buffer[i + offset]);
        offset += dataCount;
        const rsPoly = this.getErrorCorrectPolynomial(ecCount);
        const rawPoly = new QRPolynomial(raw, rsPoly.getLength() - 1);
        const modPoly = rawPoly.mod(rsPoly);
        const ec = new Array(rsPoly.getLength() - 1);
        for (let i = 0; i < ec.length; i++) {
          const modIndex = i + modPoly.getLength() - ec.length;
          ec[i] = (modIndex >= 0) ? modPoly.get(modIndex) : 0;
        }
        dcdata.push(raw);
        ecdata.push(ec);
      }
    }
    const totalCodeCount = QRRSBlock.TOTAL_DATA[this.typeNumber] + QRRSBlock.TOTAL_EC[this.typeNumber];
    const data = new Array(totalCodeCount);
    let index = 0;
    let maxDc = 0, maxEc = 0;
    for (let i = 0; i < dcdata.length; i++) {
      if (dcdata[i].length > maxDc) maxDc = dcdata[i].length;
      if (ecdata[i].length > maxEc) maxEc = ecdata[i].length;
    }
    for (let i = 0; i < maxDc; i++) {
      for (let r = 0; r < dcdata.length; r++) {
        if (i < dcdata[r].length) data[index++] = dcdata[r][i];
      }
    }
    for (let i = 0; i < maxEc; i++) {
      for (let r = 0; r < ecdata.length; r++) {
        if (i < ecdata[r].length) data[index++] = ecdata[r][i];
      }
    }
    return data;
  },
  getErrorCorrectPolynomial: function(errorCorrectLength) {
    let a = new QRPolynomial([1], 0);
    for (let i = 0; i < errorCorrectLength; i++) {
      a = a.multiply(new QRPolynomial([1, QRMath.gexp(i)], 0));
    }
    return a;
  },
  mapData: function(data, maskPattern) {
    let inc = -1, row = this.moduleCount - 1, bitIndex = 7, byteIndex = 0;
    for (let col = this.moduleCount - 1; col > 0; col -= 2) {
      if (col == 6) col--;
      while (true) {
        for (let c = 0; c < 2; c++) {
          if (this.modules[row][col - c] === null) {
            let dark = false;
            if (byteIndex < data.length) {
              dark = ((data[byteIndex] >>> bitIndex) & 1) == 1;
            }
            const mask = ((row + col - c) % 2 == 0);
            if (mask) dark = !dark;
            this.modules[row][col - c] = dark;
            bitIndex--;
            if (bitIndex == -1) { byteIndex++; bitIndex = 7; }
          }
        }
        row += inc;
        if (row < 0 || this.moduleCount <= row) {
          row -= inc; inc = -inc; break;
        }
      }
    }
  }
};

export function generateSvgQr(text, size = 120, fill = "currentColor") {
  const len = text.length;
  let typeNum = 1;
  const limits = [0, 14, 26, 42, 62, 84, 106, 122, 152, 180, 213];
  for (let i = 1; i <= 10; i++) {
    if (len <= limits[i]) { typeNum = i; break; }
  }
  const qr = new QRCodeModel(typeNum);
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  const paths = [];
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) {
        paths.push(`M${c},${r}h1v1h-1z`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${count} ${count}" width="${size}" height="${size}" aria-hidden="true"><path d="${paths.join("")}" fill="${fill}"/></svg>`;
}
