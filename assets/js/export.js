/* ===========================================================================
   Export d'une liste de groupe — Word (.docx) et PDF — 100 % hors ligne.
   Aucune bibliothèque externe : le ZIP et le PDF sont écrits ici, octet par octet.
   =========================================================================== */
(function () {
  "use strict";

  /* ------------------------------------------------------------- utilitaires */
  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function utf8(str) {
    if (window.TextEncoder) return new TextEncoder().encode(str);
    var out = [], i, c;
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
      else out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  }
  function xmlEsc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c];
    });
  }
  function concat(parts) {
    var len = 0, i;
    for (i = 0; i < parts.length; i++) len += parts[i].length;
    var out = new Uint8Array(len), off = 0;
    for (i = 0; i < parts.length; i++) { out.set(parts[i], off); off += parts[i].length; }
    return out;
  }
  function u16(n) { return new Uint8Array([n & 255, (n >> 8) & 255]); }
  function u32(n) { return new Uint8Array([n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255]); }

  /* ZIP « stored » (sans compression) : Word et LibreOffice l'ouvrent sans problème */
  function zip(files) {
    var locals = [], centrals = [], offset = 0, i;
    for (i = 0; i < files.length; i++) {
      var f = files[i], nameBytes = utf8(f.name), data = f.data, crc = crc32(data);
      var local = concat([
        u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0),
        u32(crc), u32(data.length), u32(data.length), u16(nameBytes.length), u16(0), nameBytes, data
      ]);
      locals.push(local);
      centrals.push(concat([
        u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0),
        u32(crc), u32(data.length), u32(data.length), u16(nameBytes.length), u16(0), u16(0),
        u16(0), u16(0), u32(0), u32(offset), nameBytes
      ]));
      offset += local.length;
    }
    var central = concat(centrals);
    var end = concat([
      u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length),
      u32(central.length), u32(offset), u16(0)
    ]);
    return concat(locals.concat([central, end]));
  }

  function blobOf(bytes, type) { return new Blob([bytes], { type: type }); }

  function download(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1200);
  }

  function slug(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  /* =========================================================== WORD (.docx) */
  var NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

  function run(text, o) {
    o = o || {};
    var rpr = "<w:rPr>" + (o.bold ? "<w:b/>" : "") +
      '<w:sz w:val="' + (o.size || 19) + '"/><w:szCs w:val="' + (o.size || 19) + '"/>' +
      '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/>' +
      (o.color ? '<w:color w:val="' + o.color + '"/>' : "") +
      (o.rtl ? "<w:lang w:bidi=\"ar-MA\"/>" : "") + "</w:rPr>";
    return "<w:r>" + rpr + '<w:t xml:space="preserve">' + xmlEsc(text) + "</w:t></w:r>";
  }
  function par(text, o) {
    o = o || {};
    var ppr = "<w:pPr>" +
      '<w:spacing w:before="' + (o.before == null ? 40 : o.before) + '" w:after="' + (o.after == null ? 40 : o.after) + '"/>' +
      '<w:jc w:val="' + (o.align || "left") + '"/>' + "</w:pPr>";
    return "<w:p>" + ppr + run(text, o) + "</w:p>";
  }
  function cell(text, width, o) {
    o = o || {};
    return '<w:tc><w:tcPr><w:tcW w:w="' + width + '" w:type="dxa"/>' +
      (o.shade ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.shade + '"/>' : "") +
      '<w:vAlign w:val="center"/></w:tcPr>' + par(text, o) + "</w:tc>";
  }

  function logoDrawing(rid, cx, cy) {
    return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">' +
      '<wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/>' +
      '<wp:docPr id="1" name="Logo SGS ASRI"/>' +
      '<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      "<pic:pic><pic:nvPicPr><pic:cNvPr id=\"1\" name=\"logo.png\"/><pic:cNvPicPr/></pic:nvPicPr>" +
      '<pic:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>' +
      '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>' +
      "</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>";
  }

  /* Hauteur du logo en EMU pour une largeur de 1 500 000 EMU (4,17 cm),
     deduite du ratio reel de l'image : jamais etire ni coupe. */
  function logoCy(doc) {
    var sz = doc.logoSize;
    if (!sz || !sz.w) return 451000;
    return Math.round(1500000 * sz.h / sz.w);
  }
  function headerXml(logo) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      "<w:hdr " + NS + ">" +
      '<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="60"/></w:pPr>' + logo + "</w:p>" +
      par("Établissement de formation professionnelle", { align: "center", size: 22, bold: true, color: "1F3A56", before: 0, after: 0 }) +
      par("Année scolaire 2026/2027", { align: "center", size: 18, color: "5B6B7C", before: 0, after: 120 }) +
      "</w:hdr>";
  }

  function buildDocx(doc) {
    var rows = doc.rows;
    var cols = doc.columns; // [{label, width, get(row), rtl}]
    var body = "";

    body += par(doc.title, { size: 30, bold: true, color: "12283C", before: 0, after: 60 });
    body += par(doc.subtitle, { size: 20, color: "3F5568", before: 0, after: 40 });
    body += par(doc.meta, { size: 17, color: "5B6B7C", before: 0, after: doc.dates ? 30 : 160 });
    if (doc.dates) body += par(doc.dates, { size: 15, color: "5B6B7C", before: 0, after: 160 });

    /* tableau */
    function W(c) { return Math.round((c.w || 0.2) * 9638); }
    var grid = cols.map(function (c) { return '<w:gridCol w:w="' + W(c) + '"/>'; }).join("");
    var head = "<w:tr><w:trPr><w:tblHeader/></w:trPr>" + cols.map(function (c) {
      return cell(c.label, W(c), { bold: true, size: 16, shade: "E8EFF5", color: "12283C", align: c.rtl ? "right" : "left", rtl: !!c.rtl });
    }).join("") + "</w:tr>";
    var bodyRows = rows.map(function (r, i) {
      return "<w:tr><w:trPr><w:cantSplit/></w:trPr>" + cols.map(function (c) {
        var v = c.get(r, i);
        return cell(v, W(c), { size: 17, align: c.rtl ? "right" : (c.num ? "center" : "left"), rtl: !!c.rtl });
      }).join("") + "</w:tr>";
    }).join("");

    body += "<w:tbl><w:tblPr>" +
      '<w:tblW w:w="5000" w:type="pct"/>' +
      '<w:tblLayout w:type="fixed"/>' +
      "<w:tblBorders>" +
      '<w:top w:val="single" w:sz="6" w:space="0" w:color="9FB3C4"/>' +
      '<w:left w:val="single" w:sz="6" w:space="0" w:color="9FB3C4"/>' +
      '<w:bottom w:val="single" w:sz="6" w:space="0" w:color="9FB3C4"/>' +
      '<w:right w:val="single" w:sz="6" w:space="0" w:color="9FB3C4"/>' +
      '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="C9D6E2"/>' +
      '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="C9D6E2"/>' +
      "</w:tblBorders>" +
      '<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar>' +
      "</w:tblPr><w:tblGrid>" + grid + "</w:tblGrid>" + head + bodyRows + "</w:tbl>";

    if (doc.note) body += par(doc.note, { size: 16, color: "8A5A00", before: 140, after: 0 });

    /* visa */
    body += par("", { size: 18, before: 240, after: 0 });
    body += "<w:tbl><w:tblPr><w:tblW w:w=\"5000\" w:type=\"pct\"/><w:tblBorders>" +
      '<w:top w:val="single" w:sz="4" w:space="0" w:color="C9D6E2"/>' +
      '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="C9D6E2"/>' +
      '<w:left w:val="single" w:sz="4" w:space="0" w:color="C9D6E2"/>' +
      '<w:right w:val="single" w:sz="4" w:space="0" w:color="C9D6E2"/>' +
      '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="C9D6E2"/>' +
      "</w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w=\"4763\"/><w:gridCol w:w=\"4763\"/></w:tblGrid>" +
      '<w:tr><w:trPr><w:trHeight w:val="1700"/></w:trPr>' +
      cell("Visa du surveillant général", 4763, { size: 16, color: "5B6B7C", align: "left" }) +
      cell("Cachet de l'établissement", 4763, { size: 16, color: "5B6B7C", align: "left" }) +
      "</w:tr></w:tbl>";

    var sectPr = "<w:sectPr>" +
      '<w:headerReference w:type="default" r:id="rId2"/>' +
      '<w:pgSz w:w="11906" w:h="16838"/>' +
      '<w:pgMar w:top="1700" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567"/>' +
      "</w:sectPr>";

    var documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      "<w:document " + NS + "><w:body>" + body + sectPr + "</w:body></w:document>";

    var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Default Extension="png" ContentType="image/png"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' +
      "</Types>";

    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      "</Relationships>";

    var docRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' +
      "</Relationships>";

    var headerRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>' +
      "</Relationships>";

    var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      "<w:docDefaults><w:rPrDefault><w:rPr>" +
      '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/><w:sz w:val="19"/><w:szCs w:val="19"/>' +
      "</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>" +
      '<w:spacing w:after="40" w:line="252" w:lineRule="auto"/>' +
      "</w:pPr></w:pPrDefault></w:docDefaults>" +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
      "</w:styles>";

    var logoBytes = doc.logoBytes;
    var files = [
      { name: "[Content_Types].xml", data: utf8(contentTypes) },
      { name: "_rels/.rels", data: utf8(rels) },
      { name: "word/document.xml", data: utf8(documentXml) },
      { name: "word/_rels/document.xml.rels", data: utf8(docRels) },
      { name: "word/styles.xml", data: utf8(styles) },
      { name: "word/header1.xml", data: utf8(headerXml(logoDrawing("rId1", 1500000, logoCy(doc)))) },
      { name: "word/_rels/header1.xml.rels", data: utf8(headerRels) },
      { name: "word/media/logo.png", data: logoBytes }
    ];
    return blobOf(zip(files), "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  }

  window.ExportDoc = { docx: buildDocx, download: download, slug: slug, utf8: utf8 };

  /* ================================================================== PDF */
  /* Pages A4 rendues sur canvas (le texte arabe est mis en forme par le
     navigateur), puis emballées dans un PDF minimal, sans aucune police à
     embarquer. Le fichier s'ouvre et s'imprime partout. */

  var A4 = { w: 1654, h: 2339 };          /* 200 dpi */
  var MM = A4.w / 210;                    /* pixels par millimètre */
  var MARGIN = Math.round(18 * MM);

  function loadImage(src) {
    return new Promise(function (res, rej) {
      var img = new Image();
      img.onload = function () { res(img); };
      img.onerror = function () { rej(new Error("logo")); };
      img.src = src;
    });
  }

  function jpegBytes(canvas) {
    var dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    var b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function pdfFromJpegs(pages) {
    var enc = function (s) { return utf8(s); };
    var chunks = [], offsets = [], cursor = 0;
    function push(u8) { chunks.push(u8); cursor += u8.length; }
    function obj(n, body, stream) {
      offsets[n] = cursor;
      push(enc(n + " 0 obj\n" + body + "\n"));
      if (stream) { push(enc("stream\n")); push(stream); push(enc("\nendstream\n")); }
      push(enc("endobj\n"));
    }
    push(enc("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n"));
    var n = pages.length;
    var kids = [];
    for (var i = 0; i < n; i++) kids.push((3 + i * 3) + " 0 R");
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    obj(2, "<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + n + " >>");
    for (var p = 0; p < n; p++) {
      var pageNo = 3 + p * 3, contentNo = pageNo + 1, imgNo = pageNo + 2;
      obj(pageNo, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] " +
        "/Resources << /XObject << /Im0 " + imgNo + " 0 R >> >> /Contents " + contentNo + " 0 R >>");
      var content = enc("q 595.28 0 0 841.89 0 0 cm /Im0 Do Q\n");
      obj(contentNo, "<< /Length " + content.length + " >>", content);
      obj(imgNo, "<< /Type /XObject /Subtype /Image /Width " + A4.w + " /Height " + A4.h +
        " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + pages[p].length + " >>", pages[p]);
    }
    var xref = cursor;
    var lines = ["xref\n0 " + (3 + n * 3) + "\n", "0000000000 65535 f \n"];
    for (var k = 1; k < 3 + n * 3; k++) {
      lines.push(("0000000000" + (offsets[k] || 0)).slice(-10) + " 00000 n \n");
    }
    push(enc(lines.join("")));
    push(enc("trailer\n<< /Size " + (3 + n * 3) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n"));
    return concat(chunks);
  }

  function drawHeader(ctx, logo, doc, pageNo, total) {
    var x = MARGIN, y = MARGIN;
    if (logo) {
      var lw = 210, lh = Math.round(lw * logo.height / logo.width);
      ctx.drawImage(logo, x, y, lw, lh);
    }
    var rx = A4.w - MARGIN;
    ctx.textAlign = "right";
    ctx.fillStyle = "#1F3A56";
    ctx.font = "bold 26px Quicksand, Ubuntu, sans-serif";
    ctx.fillText("Établissement de formation professionnelle", rx, y + 30);
    ctx.fillStyle = "#5B6B7C";
    ctx.font = "17px Ubuntu, sans-serif";
    ctx.fillText("", rx, y + 58);
    ctx.fillText("", rx, y + 80);
    ctx.fillStyle = "#12283C";
    ctx.font = "bold 19px Ubuntu, sans-serif";
    ctx.fillText("Année scolaire 2026/2027", rx, y + 108);

    var lineY = y + 132;
    ctx.strokeStyle = "#C9D6E2"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, lineY); ctx.lineTo(rx, lineY); ctx.stroke();

    ctx.textAlign = "left";
    return lineY + 46;
  }

  function drawFooter(ctx, doc, pageNo, total) {
    var y = A4.h - MARGIN + 6;
    ctx.strokeStyle = "#DCE6EF"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(MARGIN, y - 26); ctx.lineTo(A4.w - MARGIN, y - 26); ctx.stroke();
    ctx.fillStyle = "#6B7C8F"; ctx.font = "15px Ubuntu, sans-serif"; ctx.textAlign = "left";
    ctx.fillText(doc.footer, MARGIN, y);
    ctx.textAlign = "right";
    ctx.fillText("Page " + pageNo + " / " + total, A4.w - MARGIN, y);
  }

  function drawTableHead(ctx, cols, x0, y, totalW, rowH) {
    var x = x0;
    ctx.fillStyle = "#E8EFF5";
    ctx.fillRect(x0, y, totalW, rowH);
    ctx.fillStyle = "#12283C";
    ctx.font = "bold 16px Ubuntu, sans-serif";
    for (var i = 0; i < cols.length; i++) {
      var w = cols[i].w * totalW;
      ctx.textAlign = cols[i].rtl ? "right" : (cols[i].num ? "center" : "left");
      var tx = cols[i].rtl ? x + w - 10 : (cols[i].num ? x + w / 2 : x + 10);
      ctx.fillText(cols[i].label, tx, y + rowH / 2 + 6);
      x += w;
    }
    ctx.strokeStyle = "#9FB3C4"; ctx.lineWidth = 1.4;
    ctx.strokeRect(x0, y, totalW, rowH);
  }

  function buildPdf(doc) {
    return loadImage(doc.logoData).then(function (logo) {
      var pages = [], total = 1;
      var totalW = A4.w - MARGIN * 2;
      var rowH = 40, headH = 46;

      function newPage() {
        var c = document.createElement("canvas");
        c.width = A4.w; c.height = A4.h;
        var ctx = c.getContext("2d");
        ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, A4.w, A4.h);
        var y = drawHeader(ctx, logo, doc, pages.length + 1, 0);
        return { canvas: c, ctx: ctx, y: y };
      }

      var page = newPage();

      /* titre + meta, uniquement sur la première page */
      var ctx = page.ctx, y = page.y;
      ctx.fillStyle = "#12283C"; ctx.textAlign = "left";
      ctx.font = "bold 34px Quicksand, Ubuntu, sans-serif";
      ctx.fillText(doc.title, MARGIN, y + 18);
      y += 54;
      ctx.fillStyle = "#3F5568"; ctx.font = "20px Ubuntu, sans-serif";
      ctx.fillText(doc.subtitle, MARGIN, y);
      y += 34;
      ctx.fillStyle = "#5B6B7C"; ctx.font = "17px Ubuntu, sans-serif";
      ctx.fillText(doc.meta, MARGIN, y);
      y += 34;
      if (doc.dates) {
        ctx.font = "16px Ubuntu, sans-serif";
        ctx.fillText(doc.dates, MARGIN, y);
        y += 30;
      }
      y += 14;

      var bottomLimit = A4.h - MARGIN - 60;
      var x0 = MARGIN;

      var tableTop = y;              /* haut réel du tableau, pour la bordure */
      drawTableHead(ctx, doc.columns, x0, y, totalW, headH);
      y += headH;

      doc.rows.forEach(function (r, i) {
        if (y + rowH > bottomLimit) {
          pages.push(page.canvas);
          page = newPage();
          ctx = page.ctx; y = page.y + 10;
          drawTableHead(ctx, doc.columns, x0, y, totalW, headH);
          y += headH;
        }
        if (i % 2 === 1) {
          ctx.fillStyle = "#F7FAFC";
          ctx.fillRect(x0, y, totalW, rowH);
        }
        var x = x0;
        ctx.font = "17px Ubuntu, sans-serif";
        ctx.fillStyle = "#1B2C3D";
        for (var k = 0; k < doc.columns.length; k++) {
          var col = doc.columns[k], w = col.w * totalW;
          var raw = col.get(r, i);
          var val = (raw === "" || raw == null) ? (col.blank ? "" : "—") : raw;
          if (val !== "") {
            ctx.textAlign = col.rtl ? "right" : (col.num ? "center" : "left");
            var tx = col.rtl ? x + w - 10 : (col.num ? x + w / 2 : x + 10);
            ctx.fillStyle = val === "—" ? "#9AA9B8" : "#1B2C3D";
            /* une valeur plus large que sa colonne est coupée avec « … » :
               sans cela elle déborde sur la colonne voisine. */
            var txt = String(val), maxW = w - 16;
            if (ctx.measureText(txt).width > maxW) {
              while (txt.length > 1 && ctx.measureText(txt + "…").width > maxW) txt = txt.slice(0, -1);
              txt = txt.replace(/\s+$/, "") + "…";
            }
            ctx.fillText(txt, tx, y + rowH / 2 + 6);
          }
          x += w;
        }
        ctx.strokeStyle = "#DCE6EF"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x0, y + rowH); ctx.lineTo(x0 + totalW, y + rowH); ctx.stroke();
        y += rowH;
      });

      /* bordure du tableau */
      ctx.strokeStyle = "#9FB3C4"; ctx.lineWidth = 1.4;
      ctx.strokeRect(x0, tableTop, totalW, y - tableTop + 0.5);

      /* note éventuelle */
      if (doc.note) {
        y += 26;
        if (y + 60 > bottomLimit) { pages.push(page.canvas); page = newPage(); ctx = page.ctx; y = page.y + 10; }
        ctx.fillStyle = "#8A5A00"; ctx.font = "italic 16px Ubuntu, sans-serif"; ctx.textAlign = "left";
        wrapText(ctx, doc.note, MARGIN, y, totalW, 24);
        y += 24 * Math.ceil(ctx.measureText(doc.note).width / totalW) + 10;
      }

      /* visa */
      y += 34;
      if (y + 190 > bottomLimit) { pages.push(page.canvas); page = newPage(); ctx = page.ctx; y = page.y + 10; }
      var boxW = (totalW - 24) / 2, boxH = 150;
      [[MARGIN, "Visa du surveillant général"], [MARGIN + boxW + 24, "Cachet de l'établissement"]].forEach(function (b) {
        ctx.strokeStyle = "#C9D6E2"; ctx.lineWidth = 1.2;
        ctx.strokeRect(b[0], y, boxW, boxH);
        ctx.fillStyle = "#5B6B7C"; ctx.font = "16px Ubuntu, sans-serif"; ctx.textAlign = "left";
        ctx.fillText(b[1], b[0] + 12, y + 28);
      });

      pages.push(page.canvas);
      total = pages.length;
      pages.forEach(function (cv, i) {
        var c2 = cv.getContext("2d");
        drawFooter(c2, doc, i + 1, total);
      });

      return blobOf(pdfFromJpegs(pages.map(jpegBytes)), "application/pdf");
    });
  }

  function wrapText(ctx, text, x, y, maxW, lh) {
    var words = String(text).split(" "), line = "", yy = y;
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + " " + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, yy); line = words[i]; yy += lh; }
      else line = test;
    }
    if (line) ctx.fillText(line, x, yy);
  }

  window.ExportDoc.pdf = buildPdf;
  window.ExportDoc.zip = zip;
})();
  /* ===========================================================================
     Fiches officielles imprimables — 100 % hors ligne.
       • Feuille d'absence hebdomadaire (A4 paysage, une page par groupe)
       • Liste des internes (A4 portrait)
       • Attestation de scolarité (A4 portrait)
     Le modèle Word fourni par l'utilisateur fait foi pour la mise en page.
     =========================================================================== */
  (function () {

    /* primitives du premier module d'export (même dossier, chargé avant) */
    var zip = window.ExportDoc.zip;
    var utf8 = window.ExportDoc.utf8;
    function concat(parts) {
      var len = 0, i;
      for (i = 0; i < parts.length; i++) len += parts[i].length;
      var out = new Uint8Array(len), off = 0;
      for (i = 0; i < parts.length; i++) { out.set(parts[i], off); off += parts[i].length; }
      return out;
    }
    function loadImage(src) {
      return new Promise(function (res, rej) {
        var img = new Image();
        img.onload = function () { res(img); };
        img.onerror = function () { rej(new Error("image")); };
        img.src = src;
      });
    }

    var DBX = window.DB || {};
    var PX = DBX.personnes || [];

    /* ---------------------------------------------------------- configuration */
    /* Libellés repris tels quels du modèle Word (filière + code de groupe). */
    var GROUPES = [
      { code: "SES11", groupe: "SES11", filiere: "Systèmes Energie Solaire (SES)" },
      { code: "SES12", groupe: "SES12", filiere: "Systèmes Energie Solaire (SES)" },
      { code: "SES21", groupe: "SES21", filiere: "Systèmes Energie Solaire (SES)" },
      { code: "SES22", groupe: "SES22", filiere: "Systèmes Energie Solaire (SES)" },
      { code: "EE11", groupe: "EE11", filiere: "Efficacité Énergétique (EE)" },
      { code: "EE21", groupe: "EE21", filiere: "Efficacité Énergétique (EE)" },
      { code: "SEO11", groupe: "SEO11", filiere: "Systèmes Éoliens (SEO)" },
      { code: "SEO21", groupe: "SEO21", filiere: "Systèmes Éoliens (SEO)" },
      { code: "TSPV11", groupe: "TSPV11", filiere: "Technicien des systèmes photovoltaïques" },
      { code: "TSPV21", groupe: "TSPV21", filiere: "Technicien des systèmes photovoltaïques" },
      { code: "BPR1", groupe: "BPR1", filiere: "Bac Pro (matières professionnelles)" },
      { code: "BPR2", groupe: "BPR2", filiere: "Bac Pro (matières professionnelles)" }
    ];

    /* Marques portées à la main dans le modèle Word, conservées telles quelles.
       « (Interne) » n'est pas ici : il vient de la base (colonne INTERNAT). */
    var ANNOT = {};

    /* S1 = lundi 14/09/2026 : le modèle porte « S15 » pour la semaine du 21/12/2026. */
    var SEM_BASE = Date.UTC(2026, 8, 14);
    var REF_ABSENCE = "Feuille d'absence — modèle de démonstration";
    var REF_ATTEST = "Attestation de scolarité — modèle de démonstration";
    var ARTICLE16 = "• Article 16 : Aucun retard après le début d'une séance de formation n'autorise le stagiaire " +
      "à y assister sauf après délivrance d'un billet d'entrée par le surveillant général.";
    var NOTE_INTERNE = "-     (Int) Stagiaires interne : Tout retard ou absence sans motif légal est strictement " +
      "interdit aux stagiaires internes, conformément aux articles 16, 18 et 19 du règlement intérieur.";

    /* ------------------------------------------------------------- utilitaires */
    function esc(s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c];
      });
    }
    function normName(s) {
      return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .toUpperCase().replace(/[^A-Z0-9\u0600-\u06FF]+/g, " ").trim();
    }
    function isAr(s) { return /[\u0600-\u06FF]/.test(String(s || "")); }
    function pad2(n) { return (n < 10 ? "0" : "") + n; }
    function isoOf(d) { return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate()); }
    function parseIso(s) {
      var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ""));
      return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null;
    }
    function frDate(iso) {
      var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
      return m ? m[3] + "/" + m[2] + "/" + m[1] : "—";
    }
    /* Lundi prochain : si l'on est lundi, on prépare la semaine suivante. */
    function lundiProchain(now) {
      var d = now ? new Date(now) : new Date();
      var day = d.getDay(); /* 0 = dimanche, 1 = lundi */
      var add = day === 1 ? 7 : (8 - day) % 7 || 7;
      var t = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + add);
      return isoOf(new Date(t));
    }
    function semaineNum(iso) {
      var t = parseIso(iso);
      if (t == null) return "";
      return Math.round((t - SEM_BASE) / 604800000) + 1;
    }
    function groupeInfo(code) {
      for (var i = 0; i < GROUPES.length; i++) if (GROUPES[i].code === code) return GROUPES[i];
      return { code: code, groupe: code, filiere: "" };
    }
    function personnesDe(code) {
      var out = PX.filter(function (p) { return p.groupe === code; });
      out.sort(function (a, b) {
        var na = (a.nom || "") + " " + (a.prenom || ""), nb = (b.nom || "") + " " + (b.prenom || "");
        return na.localeCompare(nb, isAr(na) ? "ar" : "fr", { sensitivity: "base" });
      });
      return out;
    }
    function nomComplet(p) {
      var l = [(p.nom || ""), (p.prenom || "")].join(" ").replace(/\s+/g, " ").trim();
      if (l) return l;
      return [(p.nomAr || ""), (p.prenomAr || "")].join(" ").replace(/\s+/g, " ").trim();
    }
    function estInterne(p) { return /interne/i.test(p.internat || ""); }
    function nomMaj(s) { return isAr(s) ? s : String(s || "").toUpperCase(); }
    function nomFeuille(p) {
      var n = nomMaj(nomComplet(p));
      var an = ANNOT[normName(n)] || "";
      var out = n + (an ? " " + an : "");
      if (estInterne(p)) out += " (Interne)";
      return out;
    }
    /* Niveau : TS = cycle Technicien Spécialisé, T = Technicien (sans « Spécialisé »). */
    function niveauBacPro(g) {
      var c = String(g || "").toUpperCase();
      if (c === "BPR1") return "BPR1";
      if (c === "BPR2") return "BPR2";
      if (c === "TCPI-1") return "TC";
      return "";
    }
    function niveauTexte(p) {
      if (typeof p === "string") {
        var nb0 = niveauBacPro(p);
        if (nb0) return nb0;
        var ppl = (window.DB && window.DB.personnes) || [], i0;
        for (i0 = 0; i0 < ppl.length; i0++) if (ppl[i0].groupe === p) { p = ppl[i0]; break; }
        if (typeof p === "string") return "";
      }
      p = p || {};
      if (String(p.type || p.cursus || "").toLowerCase().indexOf("bac pro") >= 0) {
        var nb1 = niveauBacPro(p.groupe);
        if (nb1) return nb1;
      }
      var annee = /^1/.test(p.annee || "") ? "1ère" : (/^2/.test(p.annee || "") ? "2ème" : "");
      if (!annee) return "";
      if (p.type === "T") return annee + " année Technicien";
      if (p.type === "TS") return annee + " année du cycle Technicien Spécialisé";
      return annee + " année";
    }
    function dureeTexte(p) { return (p.type === "TS" || p.type === "T") ? "Deux ans" : ""; }

    /* ------------------------------------------------------------ XML Word */
    var NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
      'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
      'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
      'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

    function rpr(o) {
      o = o || {};
      return "<w:rPr>" + (o.b ? "<w:b/>" : "") +
        '<w:sz w:val="' + (o.sz || 18) + '"/><w:szCs w:val="' + (o.sz || 18) + '"/>' +
        '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/>' +
        (o.color ? '<w:color w:val="' + o.color + '"/>' : "") + "</w:rPr>";
    }
    function rt(t, o) { return '<w:r>' + rpr(o) + '<w:t xml:space="preserve">' + esc(t) + "</w:t></w:r>"; }
    function pBdr(b) {
      var s = "<w:pBdr>";
      ["top", "left", "bottom", "right"].forEach(function (k) {
        if (b[k]) s += "<w:" + k + ' w:val="single" w:sz="' + (b[k].sz || 8) + '" w:space="' +
          (b[k].space == null ? 4 : b[k].space) + '" w:color="' + (b[k].color || "000000") + '"/>';
      });
      return s + "</w:pBdr>";
    }
    function pp(inner, o) {
      o = o || {};
      return "<w:p><w:pPr>" +
        '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after || 0) + '"' +
        (o.line ? ' w:line="' + o.line + '" w:lineRule="auto"' : "") + "/>" +
        (o.align ? '<w:jc w:val="' + o.align + '"/>' : "") +
        (o.borders ? pBdr(o.borders) : "") +
        (o.ind ? '<w:ind w:left="' + o.ind.left + '" w:right="' + (o.ind.right || 0) + '"/>' : "") +
        (o.keep ? "<w:keepNext/>" : "") +
        (o.rtl ? '<w:bidi/>' : "") +
        "</w:pPr>" + inner + "</w:p>";
    }
    function tc(w, span, inner, o) {
      o = o || {};
      return "<w:tc><w:tcPr>" +
        '<w:tcW w:w="' + w + '" w:type="dxa"/>' +
        (span > 1 ? '<w:gridSpan w:val="' + span + '"/>' : "") +
        '<w:vAlign w:val="' + (o.vAlign || "center") + '"/>' +
        (o.shade ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.shade + '"/>' : "") +
        "</w:tcPr>" + inner + "</w:tc>";
    }
    function cellText(w, span, text, o) {
      o = o || {};
      var par = pp(rt(text, { b: o.b, sz: o.sz || 16, color: o.color }), { align: o.align || "left", rtl: !!o.rtl });
      return tc(w, span, par, o);
    }
    function tblBorders(sz, color) {
      sz = sz || 6;
      color = color || "000000";
      return "<w:tblBorders>" +
        ["top", "left", "bottom", "right", "insideH", "insideV"].map(function (k) {
          return "<w:" + k + ' w:val="single" w:sz="' + sz + '" w:space="0" w:color="' + color + '"/>';
        }).join("") + "</w:tblBorders>";
    }
    function tblNoBorders() {
      return "<w:tblBorders>" + ["top", "left", "bottom", "right", "insideH", "insideV"].map(function (k) {
        return "<w:" + k + ' w:val="nil"/>';
      }).join("") + "</w:tblBorders>";
    }
    function pageBreak() { return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'; }

    /* --------------------------------------------------------- emballage docx */
    function blobOf(u8, type) { return new Blob([u8], { type: type }); }

    function makeDocx(o) {
      var media = o.media || [];
      var mediaRels = media.map(function (m, i) {
        return '<Relationship Id="rId' + (10 + i) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + m.name + '"/>';
      }).join("");
      var docRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        (o.footer ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' : "") +
        mediaRels + "</Relationships>";

      var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Default Extension="png" ContentType="image/png"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
        (o.footer ? '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' : "") +
        "</Types>";

      var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        "</Relationships>";

      var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        "<w:docDefaults><w:rPrDefault><w:rPr>" +
        '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/><w:sz w:val="18"/><w:szCs w:val="18"/>' +
        "</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>" +
        '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>' +
        "</w:pPr></w:pPrDefault></w:docDefaults>" +
        '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
        "</w:styles>";

      var documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        "<w:document " + NS + "><w:body>" + o.body + o.sectPr + "</w:body></w:document>";

      var files = [
        { name: "[Content_Types].xml", data: utf8(contentTypes) },
        { name: "_rels/.rels", data: utf8(rels) },
        { name: "word/document.xml", data: utf8(documentXml) },
        { name: "word/_rels/document.xml.rels", data: utf8(docRels) },
        { name: "word/styles.xml", data: utf8(styles) }
      ];
      if (o.footer) {
        var footerXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          "<w:ftr " + NS + ">" + pp(rt(o.footer, { sz: 14, color: "404040" }), { align: "left" }) + "</w:ftr>";
        files.push({ name: "word/footer1.xml", data: utf8(footerXml) });
        files.push({
          name: "word/_rels/footer1.xml.rels",
          data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>')
        });
      }
      media.forEach(function (m) { files.push({ name: "word/media/" + m.name, data: m.bytes }); });
      return blobOf(zip(files), "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    }

    function logoBytes() {
      var b64 = String(window.LOGO_DATA || "").split(",")[1] || "";
      var bin = atob(b64), out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    function pngSize(bytes) {
      if (!bytes || bytes.length < 24) return { w: 1280, h: 612 };
      var w = ((bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]) >>> 0;
      var h = ((bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23]) >>> 0;
      return (w > 0 && h > 0) ? { w: w, h: h } : { w: 1280, h: 612 };
    }
    var LOGO = logoBytes();
    var LOGO_SIZE = pngSize(LOGO);
    function logoExtent(widthEmu) { return { cx: widthEmu, cy: Math.round(widthEmu * LOGO_SIZE.h / LOGO_SIZE.w) }; }
    /* ======================================================================
       1) FEUILLE D'ABSENCE HEBDOMADAIRE — A4 paysage, une page par groupe
       ====================================================================== */
    /* grille : N° + Nom, puis 6 jours de largeur egale, chacun en 4 sous-colonnes egales */
    var GW = [666, 2972].concat((function () { var a = [], i; for (i = 0; i < 24; i++) a.push(490); return a; })());
    var JOURS = ["LUN", "MAR", "MERC", "JEU", "VEN", "SAM"];
    var TARGET_ROWS = 24; /* lignes de données du modèle (23 noms + 1 vide) */

    function gridWidths() {
      var tot = GW.reduce(function (a, b) { return a + b; }, 0);
      var target = 15300; /* 27 cm : la largeur utile de la page */
      return GW.map(function (w) { return Math.round(w * target / tot); });
    }

    function feuilleData(code, semaineIso, numSemaine) {
      var g = groupeInfo(code);
      var rows = personnesDe(code);
      var noms = rows.map(function (p) { return { nom: nomFeuille(p), rtl: isAr(nomComplet(p)) }; });
      var fillers = Math.max(0, TARGET_ROWS - noms.length);
      var niveau = "";
      if (rows.length) {
        var types = {};
        rows.forEach(function (p) { types[p.type] = (types[p.type] || 0) + 1; });
        var t = Object.keys(types).sort(function (a, b) { return types[b] - types[a]; })[0] || "";
        niveau = niveauTexte({ annee: rows[0].annee, type: t, groupe: code });
      }
      return {
        code: code, groupe: g.groupe, filiere: g.filiere, niveau: niveau,
        semaine: semaineIso, num: numSemaine, noms: noms, fillers: fillers,
        total: noms.length
      };
    }

    function absenceTableXml(d) {
      var W = gridWidths();
      var grid = W.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join("");
      var head = "<w:tr><w:trPr><w:trHeight w:val=\"245\" w:hRule=\"atLeast\"/><w:tblHeader/></w:trPr>" +
        cellText(W[0], 1, "N°", { b: 1, sz: 14, align: "center" }) +
        cellText(W[1], 1, "Nom et prénom", { b: 1, sz: 14 }) +
        JOURS.map(function (j, i) {
          var w = 0;
          for (var k = 2 + i * 4; k < 6 + i * 4; k++) w += W[k];
          return cellText(w, 4, j, { b: 1, sz: 14, align: "center" });
        }).join("") + "</w:tr>";

      function emptyRow(n) {
        var cells = cellText(W[0], 1, n == null ? "" : String(n), { sz: 14, align: "center" }) +
          cellText(W[1], 1, "", { sz: 14 });
        for (var i = 2; i < 26; i++) cells += tc(W[i], 1, pp("", {}), {});
        return '<w:tr><w:trPr><w:trHeight w:val="260" w:hRule="atLeast"/><w:cantSplit/></w:trPr>' + cells + "</w:tr>";
      }

      var body = d.noms.map(function (n, i) {
        var cells = cellText(W[0], 1, String(i + 1), { sz: 14, align: "center" }) +
          tc(W[1], 1, pp(rt(n.nom, { sz: 14 }), { align: n.rtl ? "right" : "left", rtl: n.rtl }), {});
        for (var k = 2; k < 26; k++) cells += tc(W[k], 1, pp("", {}), {});
        return '<w:tr><w:trPr><w:trHeight w:val="260" w:hRule="atLeast"/><w:cantSplit/></w:trPr>' + cells + "</w:tr>";
      }).join("");
      for (var f = 0; f < d.fillers; f++) body += emptyRow(d.noms.length + f + 1);

      function bottomRow(label) {
        var cells = tc(W[0] + W[1], 2, pp(rt(label, { b: 1, sz: 18 }), { align: "center" }), {});
        for (var i = 0; i < 6; i++) {
          var w = 0;
          for (var k = 2 + i * 4; k < 6 + i * 4; k++) w += W[k];
          cells += tc(w, 4, pp("", {}), {});
        }
        return '<w:tr><w:trPr><w:trHeight w:val="518" w:hRule="atLeast"/><w:cantSplit/></w:trPr>' + cells + "</w:tr>";
      }
      body += bottomRow("CODE MODULE") + bottomRow("FORMATEUR") + bottomRow("EMARGEMENT");

      var total = W.reduce(function (a, b) { return a + b; }, 0);
      return "<w:tbl><w:tblPr>" +
        '<w:tblW w:w="' + total + '" w:type="dxa"/><w:jc w:val="center"/>' +
        '<w:tblLayout w:type="fixed"/>' + tblBorders(6, "000000") +
        '<w:tblCellMar><w:top w:w="10" w:type="dxa"/><w:bottom w:w="10" w:type="dxa"/><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar>' +
        "</w:tblPr><w:tblGrid>" + grid + "</w:tblGrid>" + head + body + "</w:tbl>";
    }

    function absenceHeadXml(d) {
      var ext = logoExtent(1167396); /* 3,24 cm comme dans le modèle */
      var logo = '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">' +
        '<wp:extent cx="' + ext.cx + '" cy="' + ext.cy + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/>' +
        '<wp:docPr id="1" name="Logo SGS ASRI"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
        '<pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr>' +
        '<pic:blipFill><a:blip r:embed="rId10"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
        '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + ext.cx + '" cy="' + ext.cy + '"/></a:xfrm>' +
        '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
      var title = pp(rt("FEUILLE D'ABSENCE HEBDOMADAIRE", { b: 1, sz: 17 }), { align: "center", after: 0 }) +
        pp(rt("SGS ASRI",
          { b: 1, sz: 17 }), { align: "center", after: 0 });
      var headTbl = "<w:tbl><w:tblPr>" +
        '<w:tblW w:w="15300" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/>' + tblNoBorders() +
        '<w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar>' +
        '</w:tblPr><w:tblGrid><w:gridCol w:w="1900"/><w:gridCol w:w="11500"/><w:gridCol w:w="1900"/></w:tblGrid>' +
        "<w:tr><w:trPr><w:trHeight w:val=\"840\" w:hRule=\"atLeast\"/></w:trPr>" +
        tc(1900, 1, pp(logo, { align: "left" }), { vAlign: "center" }) +
        tc(11500, 1, title, { vAlign: "center" }) +
        tc(1900, 1, pp("", {}), {}) +
        "</w:tr></w:tbl>";

      var sem = d.semaine ? frDate(d.semaine) : "—";
      var num = d.num === "" || d.num == null ? "—" : "S" + d.num;
      var ligne = pp(rt("Filière : ", { sz: 18 }) + rt(d.filiere, { sz: 18 }) +
        rt("        Groupe : ", { sz: 18 }) + rt(d.groupe, { sz: 18, b: 1 }) +
        rt("        Année de Formation : 2026/2027", { sz: 18 }) +
        rt("        Semaine : ", { sz: 18 }) + rt(sem, { sz: 18 }) +
        rt("    --|" + num + "|--", { sz: 20, b: 1 }), { align: "center", before: 60, after: 0 });
      var niv = pp(rt("Niveau : ", { sz: 17 }) + rt(d.niveau || "—", { sz: 17 }), { align: "center", before: 20, after: 40 });
      return headTbl + ligne + niv;
    }

    function absenceNotesXml() {
      return pp(rt(ARTICLE16, { sz: 15 }), { align: "left", before: 120, after: 20 }) +
        pp(rt(NOTE_INTERNE, { sz: 15 }), { align: "left", before: 0, after: 0 });
    }

    function docxAbsence(o) {
      var codes = o.groupes || [];
      var body = "";
      codes.forEach(function (code, i) {
        var d = feuilleData(code, o.semaine, o.num);
        body += absenceHeadXml(d) + absenceTableXml(d) + absenceNotesXml();
        if (i < codes.length - 1) body += pageBreak();
      });
      var sectPr = "<w:sectPr>" +
        '<w:footerReference w:type="default" r:id="rId2"/>' +
        '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>' +
        '<w:pgMar w:top="600" w:right="720" w:bottom="600" w:left="720" w:header="300" w:footer="240"/>' +
        "</w:sectPr>";
      return makeDocx({
        body: body, sectPr: sectPr, footer: REF_ABSENCE,
        media: [{ name: "logo.png", bytes: LOGO }]
      });
    }

    /* ------------------------------------------------------------- PDF (canvas) */
    var DPI = 200, CM = DPI / 2.54;
    function pageCanvas(w, h) {
      var c = document.createElement("canvas");
      c.width = w; c.height = h;
      var ctx = c.getContext("2d");
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
      ctx.textBaseline = "middle";
      return { canvas: c, ctx: ctx };
    }
    function jpegOf(canvas) {
      var url = canvas.toDataURL("image/jpeg", 0.94);
      var b64 = url.slice(url.indexOf(",") + 1);
      var bin = atob(b64), out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    function pdfFromPages(pages, ptW, ptH) {
      var chunks = [], offsets = [], cursor = 0;
      function push(u8) { chunks.push(u8); cursor += u8.length; }
      function obj(n, body, stream) {
        offsets[n] = cursor;
        push(utf8(n + " 0 obj\n" + body + "\n"));
        if (stream) { push(utf8("stream\n")); push(stream); push(utf8("\nendstream\n")); }
        push(utf8("endobj\n"));
      }
      push(utf8("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n"));
      var n = pages.length, kids = [];
      for (var i = 0; i < n; i++) kids.push((3 + i * 3) + " 0 R");
      obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
      obj(2, "<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + n + " >>");
      for (var p = 0; p < n; p++) {
        var pageNo = 3 + p * 3, contentNo = pageNo + 1, imgNo = pageNo + 2;
        obj(pageNo, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + ptW + " " + ptH + "] " +
          "/Resources << /XObject << /Im0 " + imgNo + " 0 R >> >> /Contents " + contentNo + " 0 R >>");
        var content = utf8("q " + ptW + " 0 0 " + ptH + " 0 0 cm /Im0 Do Q\n");
        obj(contentNo, "<< /Length " + content.length + " >>", content);
        obj(imgNo, "<< /Type /XObject /Subtype /Image /Width " + pages[p].w + " /Height " + pages[p].h +
          " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + pages[p].data.length + " >>", pages[p].data);
      }
      var xref = cursor;
      var lines = ["xref\n0 " + (3 + n * 3) + "\n", "0000000000 65535 f \n"];
      for (var k = 1; k < 3 + n * 3; k++) lines.push(("0000000000" + (offsets[k] || 0)).slice(-10) + " 00000 n \n");
      push(utf8(lines.join("")));
      push(utf8("trailer\n<< /Size " + (3 + n * 3) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n"));
      return blobOf(concat(chunks), "application/pdf");
    }

    function drawLogo(ctx, img, x, y, wCm) {
      var w = wCm * CM, h = w * img.height / img.width;
      ctx.drawImage(img, x, y, w, h);
      return { w: w, h: h };
    }

    function drawAbsencePage(ctx, img, d, W, H) {
      var m = 1.27 * CM;
      /* en-tête : logo à gauche, titres centrés */
      drawLogo(ctx, img, m, m - 4, 3.24);
      ctx.fillStyle = "#000000";
      ctx.textAlign = "center";
      ctx.font = "bold 24px Ubuntu, sans-serif";
      ctx.fillText("FEUILLE D'ABSENCE HEBDOMADAIRE", W / 2, m + 12);
      ctx.font = "bold 23px Ubuntu, sans-serif";
      ctx.fillText("SGS ASRI", W / 2, m + 40);

      var sem = d.semaine ? frDate(d.semaine) : "—";
      var num = d.num === "" || d.num == null ? "—" : "S" + d.num;
      ctx.font = "22px Ubuntu, sans-serif";
      ctx.textAlign = "center";
      var parts = [
        ["Filière : ", d.filiere, false],
        ["     Groupe : ", d.groupe, true],
        ["     Année de Formation : 2026/2027", "", false],
        ["     Semaine : ", sem, false],
        ["    --|" + num + "|--", "", true]
      ];
      var widths = parts.map(function (p) {
        ctx.font = (p[2] ? "bold " : "") + "22px Ubuntu, sans-serif";
        return ctx.measureText(p[0] + p[1]).width;
      });
      var totalW = widths.reduce(function (a, b) { return a + b; }, 0);
      var x = (W - totalW) / 2, y = m + 74;
      parts.forEach(function (p, i) {
        ctx.textAlign = "left";
        ctx.font = "22px Ubuntu, sans-serif";
        ctx.fillText(p[0], x, y);
        var w0 = ctx.measureText(p[0]).width;
        ctx.font = (p[2] ? "bold " : "") + "22px Ubuntu, sans-serif";
        ctx.fillText(p[1], x + w0, y);
        x += widths[i];
      });
      ctx.textAlign = "center";
      ctx.font = "21px Ubuntu, sans-serif";
      ctx.fillText("Niveau : " + (d.niveau || "—"), W / 2, y + 26);

      /* tableau */
      var gW = gridWidths(), tot = gW.reduce(function (a, b) { return a + b; }, 0);
      var px = gW.map(function (w) { return w * (W - 2 * m) / tot; });
      var x0 = m, y0 = y + 46;
      var headH = 32, rowH = 34, botH = 72;
      var rows = d.noms.length + d.fillers;
      var tableH = headH + rows * rowH + 3 * botH;

      ctx.strokeStyle = "#000000"; ctx.lineWidth = 1.1;
      /* ligne par ligne : bordures */
      function hline(yy) { ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x0 + (W - 2 * m), yy); ctx.stroke(); }
      function vline(xx, ya, yb) { ctx.beginPath(); ctx.moveTo(xx, ya); ctx.lineTo(xx, yb); ctx.stroke(); }

      var yy = y0;
      var yData = y0 + headH + rows * rowH;
      hline(yy);
      vline(x0, yy, yy + tableH);
      vline(x0 + (W - 2 * m), yy, yy + tableH);
      /* lignes de noms : toutes les colonnes */
      var xacc = x0;
      for (var i = 0; i < 26; i++) { vline(xacc, yy + headH, yData); xacc += px[i]; }
      vline(x0 + px[0] + px[1], yData, yy + tableH);
      /* en-tete : une seule cellule par jour (4 sous-colonnes fusionnees) */
      vline(x0, yy, yy + headH);
      vline(x0 + px[0], yy, yy + headH);
      vline(x0 + px[0] + px[1], yy, yy + headH);
      var xh = x0 + px[0] + px[1];
      for (var jh = 0; jh < 6; jh++) {
        var wh = 0;
        for (var kh = 2 + jh * 4; kh < 6 + jh * 4; kh++) wh += px[kh];
        xh += wh;
        if (jh < 5) vline(xh, yy, yy + headH);
      }

      /* en-tête */
      ctx.fillStyle = "#000000";
      ctx.font = "bold 17px Ubuntu, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("N°", x0 + px[0] / 2, yy + headH / 2);
      ctx.textAlign = "left";
      ctx.fillText("Nom et prénom", x0 + px[0] + 8, yy + headH / 2);
      var xd = x0 + px[0] + px[1];
      for (var j = 0; j < 6; j++) {
        var wsum = 0;
        for (var k = 2 + j * 4; k < 6 + j * 4; k++) wsum += px[k];
        ctx.textAlign = "center";
        ctx.fillText(JOURS[j], xd + wsum / 2, yy + headH / 2);
        xd += wsum;
      }
      yy += headH; hline(yy);

      /* lignes */
      ctx.font = "19px Ubuntu, sans-serif";
      for (var r = 0; r < rows; r++) {
        var n = d.noms[r];
        if (n) {
          ctx.textAlign = "center"; ctx.fillStyle = "#000000";
          ctx.fillText(String(r + 1), x0 + px[0] / 2, yy + rowH / 2);
          ctx.textAlign = n.rtl ? "right" : "left";
          var tx = n.rtl ? x0 + px[0] + px[1] - 8 : x0 + px[0] + 8;
          ctx.fillText(n.nom, tx, yy + rowH / 2);
        } else {
          ctx.textAlign = "center";
          ctx.fillText(String(r + 1), x0 + px[0] / 2, yy + rowH / 2);
        }
        yy += rowH; hline(yy);
      }

      /* trois lignes du bas */
      ["CODE MODULE", "FORMATEUR", "EMARGEMENT"].forEach(function (lab) {
        ctx.textAlign = "center";
        ctx.font = "bold 20px Ubuntu, sans-serif";
        ctx.fillText(lab, x0 + (px[0] + px[1]) / 2, yy + botH / 2);
        var xb = x0 + px[0] + px[1];
        for (var j2 = 0; j2 < 6; j2++) {
          var ws = 0;
          for (var k2 = 2 + j2 * 4; k2 < 6 + j2 * 4; k2++) ws += px[k2];
          ctx.beginPath(); ctx.moveTo(xb, yy); ctx.lineTo(xb, yy + botH); ctx.stroke();
          xb += ws;
        }
        yy += botH; hline(yy);
        ctx.font = "19px Ubuntu, sans-serif";
      });

      /* notes */
      ctx.textAlign = "left";
      ctx.font = "16px Ubuntu, sans-serif";
      var yn = yy + 22;
      wrapText(ctx, ARTICLE16, x0, yn, W - 2 * m, 20);
      wrapText(ctx, NOTE_INTERNE, x0, yn + 40, W - 2 * m, 20);

      /* référence en pied de page */
      ctx.font = "15px Ubuntu, sans-serif";
      ctx.fillText(REF_ABSENCE, m, H - m + 6);
    }

    function wrapText(ctx, text, x, y, maxW, lh) {
      var words = String(text).split(" "), line = "", yy = y;
      for (var i = 0; i < words.length; i++) {
        var test = line ? line + " " + words[i] : words[i];
        if (ctx.measureText(test).width > maxW && line) {
          ctx.fillText(line, x, yy); line = words[i]; yy += lh;
        } else line = test;
      }
      if (line) ctx.fillText(line, x, yy);
      return yy;
    }

    function pdfAbsence(o) {
      var W = Math.round(29.7 * CM), H = Math.round(21 * CM);
      return loadImage(window.LOGO_DATA).then(function (img) {
        var pages = [];
        (o.groupes || []).forEach(function (code) {
          var d = feuilleData(code, o.semaine, o.num);
          var pg = pageCanvas(W, H);
          drawAbsencePage(pg.ctx, img, d, W, H);
          pages.push({ w: W, h: H, data: jpegOf(pg.canvas) });
        });
        return pdfFromPages(pages, 841.89, 595.28);
      });
    }

    /* ======================================================================
       2) LISTE DES INTERNES
       ====================================================================== */
    function internesRows(code) {
      var rows = (DBX.internat || []).filter(function (r) { return !code || r.Groupe === code; });
      rows = rows.slice().sort(function (a, b) {
        var ga = a.Groupe || "", gb = b.Groupe || "";
        if (ga !== gb) return ga.localeCompare(gb, "fr", { numeric: true });
        return ((a.Nom || "") + " " + (a.Prénom || "")).localeCompare((b.Nom || "") + " " + (b.Prénom || ""), "fr", { sensitivity: "base" });
      });
      return rows;
    }
    function internesGroupes() {
      var seen = {};
      (DBX.internat || []).forEach(function (r) { if (r.Groupe) seen[r.Groupe] = 1; });
      return Object.keys(seen).sort(function (a, b) { return a.localeCompare(b, "fr", { numeric: true }); });
    }
    function interneObs(r) {
      var obs = (r.Remarque || "").trim();
      if (!r.CIN) obs = obs ? obs + " · à vérifier" : "à vérifier";
      return obs;
    }

    function internesTableXml(rows) {
      var W = [560, 3300, 1600, 1900, 1200, 1946];
      var grid = W.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join("");
      var head = "<w:tr><w:trPr><w:trHeight w:val=\"300\"/><w:tblHeader/></w:trPr>" +
        ["N°", "Nom et prénom", "CIN", "Code Massar", "Chambre", "Observation"].map(function (t, i) {
          return cellText(W[i], 1, t, { b: 1, sz: 16, align: i === 0 || i === 4 ? "center" : "left", shade: "EDEDED" });
        }).join("") + "</w:tr>";
      var body = rows.map(function (r, i) {
        var nom = ((r.Nom || "") + " " + (r.Prénom || "")).trim();
        var ar = isAr(nom);
        return "<w:tr><w:trPr><w:trHeight w:val=\"270\"/><w:cantSplit/></w:trPr>" +
          cellText(W[0], 1, String(i + 1), { sz: 16, align: "center" }) +
          tc(W[1], 1, pp(rt(nom, { sz: 16 }), { align: ar ? "right" : "left", rtl: ar }), {}) +
          cellText(W[2], 1, r.CIN || "", { sz: 16 }) +
          cellText(W[3], 1, r["Code Massar"] || "", { sz: 16 }) +
          cellText(W[4], 1, r.Chambre || "", { sz: 16, align: "center" }) +
          cellText(W[5], 1, interneObs(r), { sz: 15 }) + "</w:tr>";
      }).join("");
      var total = W.reduce(function (a, b) { return a + b; }, 0);
      return "<w:tbl><w:tblPr>" +
        '<w:tblW w:w="' + total + '" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/>' +
        tblBorders(6, "000000") +
        '<w:tblCellMar><w:top w:w="20" w:type="dxa"/><w:bottom w:w="20" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar>' +
        "</w:tblPr><w:tblGrid>" + grid + "</w:tblGrid>" + head + body + "</w:tbl>";
    }

    function internesPageXml(code) {
      var rows = internesRows(code);
      var ext = logoExtent(1500000);
      var logo = '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">' +
        '<wp:extent cx="' + ext.cx + '" cy="' + ext.cy + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/>' +
        '<wp:docPr id="1" name="Logo SGS ASRI"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
        '<pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr>' +
        '<pic:blipFill><a:blip r:embed="rId10"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
        '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + ext.cx + '" cy="' + ext.cy + '"/></a:xfrm>' +
        '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
      var g = groupeInfo(code);
      return pp(logo, { align: "center", after: 60 }) +
        pp(rt("LISTE DES INTERNES", { b: 1, sz: 26 }), { align: "center", after: 40 }) +
        pp(rt("Établissement de formation professionnelle",
          { sz: 17 }), { align: "center", after: 20 }) +
        pp(rt("Année scolaire 2026/2027" + (code ? "   ·   Groupe " + code : "   ·   Tous les groupes"),
          { sz: 18, b: 1 }), { align: "center", after: 20 }) +
        pp(rt(rows.length + (rows.length > 1 ? " internes" : " interne") + " dans ce groupe", { sz: 16 }),
          { align: "center", after: 120 }) +
        internesTableXml(rows);
    }

    function docxInternes(o) {
      /* o.groupes vide = tous les groupes (une section « Tous les groupes ») */
      var codes = (o.groupes && o.groupes.length) ? o.groupes : [null];
      var body = "";
      codes.forEach(function (code, i) {
        body += internesPageXml(code);
        if (i < codes.length - 1) body += pageBreak();
      });
      var sectPr = "<w:sectPr>" +
        '<w:pgSz w:w="11906" w:h="16838"/>' +
        '<w:pgMar w:top="700" w:right="700" w:bottom="700" w:left="700" w:header="360" w:footer="360"/>' +
        "</w:sectPr>";
      return makeDocx({ body: body, sectPr: sectPr, media: [{ name: "logo.png", bytes: LOGO }] });
    }

    function pdfInternes(o) {
      var W = Math.round(21 * CM), H = Math.round(29.7 * CM);
      /* o.groupes vide = tous les groupes : une seule liste, paginée */
      var codes = (o.groupes && o.groupes.length) ? o.groupes : [null];
      return loadImage(window.LOGO_DATA).then(function (img) {
        var pages = [];
        codes.forEach(function (code) {
          var rows = internesRows(code);
          var m = 1.5 * CM, x0 = m, x1 = W - m;
          var Wc = [50, 300, 150, 172, 114, 306];
          var tot = Wc.reduce(function (a, b) { return a + b; }, 0);
          var px = Wc.map(function (w) { return w * (W - 2 * m) / tot; });
          var headH = 30, rowH = 28;
          var heads = ["N°", "Nom et prénom", "CIN", "Code Massar", "Chambre", "Observation"];
          var pg = null, ctx = null, y = 0;

          function tete() {
            ctx.strokeStyle = "#000"; ctx.lineWidth = 1;
            ctx.font = "bold 15px Ubuntu, sans-serif";
            var xa = x0;
            heads.forEach(function (h, i) {
              ctx.textAlign = i === 0 || i === 4 ? "center" : "left";
              ctx.fillText(h, xa + (i === 0 || i === 4 ? px[i] / 2 : 6), y + headH / 2);
              xa += px[i];
            });
            ctx.strokeRect(x0, y, x1 - x0, headH);
            xa = x0;
            for (var i = 1; i < px.length; i++) {
              xa += px[i - 1];
              ctx.beginPath(); ctx.moveTo(xa, y); ctx.lineTo(xa, y + headH); ctx.stroke();
            }
            y += headH;
          }

          function premierePage() {
            pg = pageCanvas(W, H); ctx = pg.ctx; y = m;
            drawLogo(ctx, img, (W - 4.2 * CM) / 2, y, 4.2);
            y += 4.2 * CM * img.height / img.width + 26;
            ctx.textAlign = "center"; ctx.fillStyle = "#000";
            ctx.font = "bold 30px Ubuntu, sans-serif"; ctx.fillText("LISTE DES INTERNES", W / 2, y); y += 34;
            ctx.font = "17px Ubuntu, sans-serif";
            ctx.fillText("Établissement de formation professionnelle", W / 2, y); y += 26;
            ctx.font = "bold 19px Ubuntu, sans-serif";
            groupeInfo(code);
            ctx.fillText("Année scolaire 2026/2027   ·   " + (code ? "Groupe " + code : "Tous les groupes"), W / 2, y); y += 24;
            ctx.font = "16px Ubuntu, sans-serif";
            ctx.fillText(rows.length + (rows.length > 1 ? " internes" : " interne") + (code ? " dans ce groupe" : ""), W / 2, y); y += 30;
            tete();
          }

          function pageSuivante(n, total) {
            pages.push({ w: W, h: H, data: jpegOf(pg.canvas) });
            pg = pageCanvas(W, H); ctx = pg.ctx; y = m;
            ctx.textAlign = "center"; ctx.fillStyle = "#000";
            ctx.font = "bold 20px Ubuntu, sans-serif";
            ctx.fillText("Liste des internes" + (code ? " — groupe " + code : "") + " (suite)", W / 2, y + 18);
            y += 40;
            tete();
          }

          premierePage();
          rows.forEach(function (r, idx) {
            if (y + rowH > H - m - 46) pageSuivante();
            ctx.font = "15px Ubuntu, sans-serif";
            var nom = ((r.Nom || "") + " " + (r.Prénom || "")).trim();
            var ar = isAr(nom);
            ctx.strokeStyle = "#000"; ctx.lineWidth = 1;
            ctx.strokeRect(x0, y, x1 - x0, rowH);
            var xa = x0;
            for (var k = 1; k < px.length; k++) {
              xa += px[k - 1];
              ctx.beginPath(); ctx.moveTo(xa, y); ctx.lineTo(xa, y + rowH); ctx.stroke();
            }
            /* un texte plus large que sa colonne est coupé avec « … » */
            function coupe(txt, largeur) {
              var t = String(txt == null ? "" : txt);
              if (ctx.measureText(t).width <= largeur) return t;
              while (t.length > 1 && ctx.measureText(t + "…").width > largeur) t = t.slice(0, -1);
              return t.replace(/\s+$/, "") + "…";
            }
            ctx.textAlign = "center"; ctx.fillStyle = "#000";
            ctx.fillText(String(idx + 1), x0 + px[0] / 2, y + rowH / 2);
            ctx.textAlign = ar ? "right" : "left";
            ctx.fillText(coupe(nom, px[1] - 12), x0 + px[0] + (ar ? px[1] - 6 : 6), y + rowH / 2);
            ctx.textAlign = "left";
            ctx.fillText(coupe(r.CIN || "", px[2] - 12), x0 + px[0] + px[1] + 6, y + rowH / 2);
            ctx.fillText(coupe(r["Code Massar"] || "", px[3] - 12), x0 + px[0] + px[1] + px[2] + 6, y + rowH / 2);
            ctx.textAlign = "center";
            ctx.fillText(coupe(r.Chambre || "", px[4] - 10), x0 + px[0] + px[1] + px[2] + px[3] + px[4] / 2, y + rowH / 2);
            ctx.textAlign = "left";
            ctx.font = "14px Ubuntu, sans-serif";
            ctx.fillText(coupe(interneObs(r), px[5] - 12), x0 + px[0] + px[1] + px[2] + px[3] + px[4] + 6, y + rowH / 2);
            y += rowH;
          });
          pages.push({ w: W, h: H, data: jpegOf(pg.canvas) });
        });
        return pdfFromPages(pages, 595.28, 841.89);
      });
    }

    /* ======================================================================
       3) ATTESTATION DE SCOLARITE
       ====================================================================== */
    function attestationChamps(p, dateLieu, dureeT) {
      var g = groupeInfo(p.groupe);
      var fil = g.filiere || p.filiere || "";
      return [
        { l: "Nom et prénom", v: nomComplet(p) },
        { l: "N°CIN", v: (p.cin || ""), right: "Code MASSAR : " + (p.massar || "") },
        { l: "Date et lieu de naissance", v: (p.naissance || "") },
        { l: "à", v: (p.villeNaissance || "").toUpperCase() },
        { l: "Est inscrit sous le numéro", v: (p.code || "") },
        { l: "Filière", v: fil + (p.groupe ? " – Groupe : " + p.groupe : "") },
        { l: "Niveau", v: niveauTexte(p) },
        { l: "Durée de la Formation", v: dureeTexte(p) || (p.type === "T" ? (dureeT || "") : "") },
        { l: "Année Scolaire", v: "2026 / 2027" }
      ];
    }

    function attestationBodyXml(p, o) {
      var ext1 = { cx: 5135880, cy: 984250 }, ext2 = { cx: 1709886, cy: 776053 };
      function img(rid, e, name) {
        return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">' +
          '<wp:extent cx="' + e.cx + '" cy="' + e.cy + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/>' +
          '<wp:docPr id="' + rid + '" name="' + name + '"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
          '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
          '<pic:pic><pic:nvPicPr><pic:cNvPr id="' + rid + '" name="' + name + '"/><pic:cNvPicPr/></pic:nvPicPr>' +
          '<pic:blipFill><a:blip r:embed="rId' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
          '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + e.cx + '" cy="' + e.cy + '"/></a:xfrm>' +
          '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
      }
      /* en-tete : bloc encadre (logo de l'institut), comme le modele */
      var headInner = (o.entete ? pp(img(11, ext1, "Entete institut"), { align: "center", after: 0 }) : "") +
        pp(img(10, ext2, "Logo SGS ASRI"), { align: "center", after: 0 });
      var head = "<w:tbl><w:tblPr>" + '<w:tblW w:w="11200" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/>' +
        tblBorders(6, "000000") +
        '<w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar>' +
        '</w:tblPr><w:tblGrid><w:gridCol w:w="11200"/></w:tblGrid><w:tr><w:trPr><w:trHeight w:val="2400" w:hRule="atLeast"/></w:trPr>' +
        tc(11200, 1, headInner, {}) + "</w:tr></w:tbl>" + pp("", { after: 120 });

      var boxTop = "<w:tbl><w:tblPr>" + '<w:tblW w:w="9600" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/>' +
        tblBorders(8, "000000") +
        '<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar>' +
        "</w:tblPr><w:tblGrid><w:gridCol w:w=\"11200\"/></w:tblGrid><w:tr>" +
        tc(11200, 1, pp(rt("Établissement de formation professionnelle",
          { b: 1, sz: 20 }), { align: "center" }), {}) + "</w:tr></w:tbl>";

      var champs = attestationChamps(p, o.dateLieu, o.dureeT);
      var rows = champs.map(function (c, i) {
        var right = c.right ? rt("        " + c.right, { b: 1, sz: 19 }) : "";
        return '<w:tr><w:trPr><w:trHeight w:val="' + (i >= 6 ? 580 : 317) + '"/></w:trPr>' +
          tc(3900, 1, pp(rt(c.l, { b: 1, sz: 19 }), { align: "left" }), {}) +
          tc(300, 1, pp(rt(":", { sz: 19 }), { align: "left" }), {}) +
          tc(6600, 1, pp(rt(c.v, { b: 1, sz: 19 }) + right, { align: "left" }), {}) + "</w:tr>";
      }).join("");

      var inner = pp(rt("ATTESTATION DE SCOLARITE", { b: 1, sz: 30 }), { align: "center", before: 240, after: 240 }) +
        pp(rt("Le Directeur de l’établissement",
          { sz: 19 }), { align: "center", after: 120 }) +
        pp(rt("Atteste que le stagiaire :", { sz: 19 }), { align: "center", after: 160 }) +
        "<w:tbl><w:tblPr><w:tblW w:w=\"10800\" w:type=\"dxa\"/><w:jc w:val=\"center\"/><w:tblLayout w:type=\"fixed\"/>" +
        tblNoBorders() + "</w:tblPr><w:tblGrid><w:gridCol w:w=\"3900\"/><w:gridCol w:w=\"300\"/><w:gridCol w:w=\"6600\"/></w:tblGrid>" +
        rows + "</w:tbl>" +
        pp(rt("Fait le " + (o.dateLieu || ""), { b: 1, sz: 19 }), { align: "left", before: 1360, after: 0 }) +
        pp(rt("Pour le Directeur de l’établissement", { b: 1, sz: 19 }), { align: "center", before: 900, after: 0 });

      var boxMain = "<w:tbl><w:tblPr>" + '<w:tblW w:w="11200" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/>' +
        tblBorders(8, "000000") +
        '<w:tblCellMar><w:top w:w="120" w:type="dxa"/><w:bottom w:w="120" w:type="dxa"/><w:left w:w="200" w:type="dxa"/><w:right w:w="200" w:type="dxa"/></w:tblCellMar>' +
        "</w:tblPr><w:tblGrid><w:gridCol w:w=\"11200\"/></w:tblGrid><w:tr><w:trPr><w:trHeight w:val=\"10600\" w:hRule=\"atLeast\"/></w:trPr>" + tc(11200, 1, inner, {}) + "</w:tr></w:tbl>";

      var foot = pp(rt("Établissement de formation professionnelle",
        { sz: 15 }), { align: "center", before: 260, after: 0 }) +
        pp(rt("", { sz: 15 }), { align: "center", after: 0 }) +
        pp(rt(REF_ATTEST, { sz: 14 }), { align: "left", before: 120, after: 0 });

      return head + boxTop + pp("", { after: 0 }) + boxMain + foot;
    }

    function estBacProSection(p) {
      return String((p && (p.type || p.cursus)) || "").toLowerCase().indexOf("bac pro") >= 0;
    }
    function docxAttestations(o) {
      o = o || {};
      o.personnes = (o.personnes || []).filter(function (p) { return !estBacProSection(p); });
      if (!o.personnes.length) { throw new Error("Bac Pro : pas d'attestation de scolarité."); }
      var body = "";
      o.personnes.forEach(function (p, i) {
        body += attestationBodyXml(p, o);
        if (i < o.personnes.length - 1) body += pageBreak();
      });
      var sectPr = "<w:sectPr>" +
        '<w:pgSz w:w="11906" w:h="16838"/>' +
        '<w:pgMar w:top="400" w:right="320" w:bottom="280" w:left="320" w:header="360" w:footer="360"/>' +
        "</w:sectPr>";
      var media = [{ name: "logo.png", bytes: LOGO }];
      if (o.entete) media.push({ name: "entete.png", bytes: o.entete });
      return makeDocx({ body: body, sectPr: sectPr, media: media });
    }

    function pdfAttestations(o) {
      o = o || {};
      o.personnes = (o.personnes || []).filter(function (p) { return !estBacProSection(p); });
      if (!o.personnes.length) { throw new Error("Bac Pro : pas d'attestation de scolarité."); }
      var W = Math.round(21 * CM), H = Math.round(29.7 * CM);
      var src = o.enteteData || window.ENTETE_IMAGE || null;
      var loads = [loadImage(window.LOGO_DATA)];
      if (src) loads.push(loadImage(src));
      return Promise.all(loads).then(function (imgs) {
        var logo = imgs[0], entete = imgs[1];
        function P(pt) { return pt * CM / 28.3465; }
        var pages = [];
        o.personnes.forEach(function (p) {
          var pg = pageCanvas(W, H), ctx = pg.ctx;
          var m = 0.63 * CM, y = 1.05 * CM;

          /* --- en-tete encadre : bloc en-tête + logo SGS ASRI (comme le modele) --- */
          var ew = 14.3 * CM, eh = entete ? ew * entete.height / entete.width : 0;
          var lw = 4.6 * CM, lh = lw * logo.height / logo.width;
          var boxW = 20 * CM, boxX = (W - boxW) / 2, boxH = eh + lh + 0.35 * CM;
          ctx.strokeStyle = "#000"; ctx.lineWidth = 1.4;
          ctx.strokeRect(boxX, y, boxW, boxH);
          if (entete) ctx.drawImage(entete, (W - ew) / 2, y + 0.10 * CM, ew, eh);
          ctx.drawImage(logo, (W - lw) / 2, y + 0.10 * CM + eh + 0.05 * CM, lw, lh);

          /* --- bandeau du titre --- */
          var bandTop = y + boxH + 0.42 * CM;
          var textW = W - 2 * m;
          ctx.strokeStyle = "#000"; ctx.lineWidth = 1.4;
          ctx.strokeRect(m, bandTop, textW, 0.68 * CM);
          ctx.fillStyle = "#000"; ctx.textAlign = "center";
          ctx.font = "bold " + P(10.5) + "px Ubuntu, sans-serif";
          ctx.fillText("Établissement de formation professionnelle", W / 2, bandTop + 0.34 * CM);

          /* --- cadre du corps --- */
          var bot2 = 25.35 * CM;
          ctx.lineWidth = 1.6;
          ctx.strokeRect(m, bandTop, textW, bot2 - bandTop);

          y = bandTop + 1.98 * CM;
          ctx.font = "bold " + P(15) + "px Ubuntu, sans-serif";
          ctx.fillText("ATTESTATION DE SCOLARITE", W / 2, y);
          y = bandTop + 2.55 * CM;
          ctx.font = P(9.5) + "px Ubuntu, sans-serif";
          ctx.fillText("Le Directeur de l’établissement", W / 2, y);
          y = bandTop + 3.0 * CM;
          ctx.fillText("", W / 2, y);
          y = bandTop + 4.2 * CM;
          ctx.textAlign = "left";
          ctx.fillText("Atteste que le stagiaire :", m + 0.9 * CM, y);

          /* --- champs (meme rythme que le docx) --- */
          y = bandTop + 5.35 * CM;
          var champs = attestationChamps(p, o.dateLieu, o.dureeT);
          champs.forEach(function (c, i) {
            if (i === 6) y += 0.46 * CM;
            ctx.textAlign = "left";
            ctx.font = "bold " + P(9.5) + "px Ubuntu, sans-serif";
            ctx.fillText(c.l, m + 0.9 * CM, y);
            ctx.font = P(9.5) + "px Ubuntu, sans-serif";
            ctx.fillText(":", m + 6.65 * CM, y);
            ctx.font = "bold " + P(9.5) + "px Ubuntu, sans-serif";
            ctx.fillText(c.v, m + 7.0 * CM, y);
            if (c.right) {
              var wv = ctx.measureText(c.v).width;
              ctx.fillText(c.right, m + 7.0 * CM + wv + 1.0 * CM, y);
            }
            y += (i >= 6 ? 1.02 : 0.56) * CM;
          });

          y += 0.66 * CM;
          ctx.textAlign = "left";
          ctx.font = "bold " + P(9.5) + "px Ubuntu, sans-serif";
          ctx.fillText("Fait le " + (o.dateLieu || ""), m + 0.9 * CM, y);
          y += 1.5 * CM;
          ctx.textAlign = "center";
          ctx.fillText("Pour le Directeur de l’établissement", W * 0.67, y);

          ctx.font = P(8) + "px Ubuntu, sans-serif"; ctx.textAlign = "center";
          ctx.fillText("Établissement de formation professionnelle", W / 2, 26.7 * CM);
          ctx.fillText("", W / 2, 27.1 * CM);
          ctx.textAlign = "left";
          ctx.fillText(REF_ATTEST, m, 27.45 * CM);

          pages.push({ w: W, h: H, data: jpegOf(pg.canvas) });
        });
        return pdfFromPages(pages, 595.28, 841.89);
      });
    }

    /* ------------------------------------------------------------- API publique */
    /* ------------------------------------------------------- santé scolaire */
    var SANTE_W = [480, 3000, 1450, 1750, 1150, 1300, 1376];
    var SANTE_HEADS = ["N°", "Nom et prénom", "CIN", "Code Massar", "Date de la visite", "Motif", "Suite / Remarque"];

    function santeTitre() { return "REGISTRE DE SANTÉ SCOLAIRE"; }
    function santeSousTitre(o) {
      var g = (o && o.groupe) || "";
      return "Année scolaire 2026/2027" + (g ? "   ·   Groupe " + g : "   ·   Tous les groupes");
    }
    function santeTableXml(rows) {
      var W = SANTE_W;
      var grid = W.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join("");
      var head = "<w:tr><w:trPr><w:trHeight w:val=\"300\"/><w:tblHeader/></w:trPr>" +
        SANTE_HEADS.map(function (t, i) {
          return cellText(W[i], 1, t, { b: 1, sz: 15, align: i === 0 || i === 4 ? "center" : "left", shade: "EDEDED" });
        }).join("") + "</w:tr>";
      var body = rows.map(function (r, i) {
        var nom = String(r.nom || "");
        var ar = isAr(nom);
        return "<w:tr><w:trPr><w:trHeight w:val=\"270\"/><w:cantSplit/></w:trPr>" +
          cellText(W[0], 1, String(i + 1), { sz: 15, align: "center" }) +
          tc(W[1], 1, pp(rt(nom, { sz: 15 }), { align: ar ? "right" : "left", rtl: ar }), {}) +
          cellText(W[2], 1, r.cin || "", { sz: 15 }) +
          cellText(W[3], 1, r.massar || "", { sz: 15 }) +
          cellText(W[4], 1, r.date || "", { sz: 15, align: "center" }) +
          cellText(W[5], 1, r.motif || "", { sz: 15 }) +
          cellText(W[6], 1, r.suite || "", { sz: 15 }) + "</w:tr>";
      }).join("");
      var total = W.reduce(function (a, b) { return a + b; }, 0);
      return "<w:tbl><w:tblPr>" +
        '<w:tblW w:w="' + total + '" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/>' +
        tblBorders(6, "000000") +
        '<w:tblCellMar><w:top w:w="20" w:type="dxa"/><w:bottom w:w="20" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar>' +
        "</w:tblPr><w:tblGrid>" + grid + "</w:tblGrid>" + head + body + "</w:tbl>";
    }
    function santeLogoRun() {
      var ext = logoExtent(1500000);
      return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">' +
        '<wp:extent cx="' + ext.cx + '" cy="' + ext.cy + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/>' +
        '<wp:docPr id="1" name="Logo SGS ASRI"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
        '<pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr>' +
        '<pic:blipFill><a:blip r:embed="rId10"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
        '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + ext.cx + '" cy="' + ext.cy + '"/></a:xfrm>' +
        '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
    }
    function docxSante(o) {
      o = o || {};
      var rows = o.rows || [];
      var body = pp(santeLogoRun(), { align: "center", after: 60 }) +
        pp(rt(santeTitre(), { b: 1, sz: 26 }), { align: "center", after: 40 }) +
        pp(rt("Établissement de formation professionnelle", { sz: 17 }), { align: "center", after: 20 }) +
        pp(rt(santeSousTitre(o), { sz: 18, b: 1 }), { align: "center", after: 20 }) +
        pp(rt(rows.length + (rows.length > 1 ? " visites enregistrées" : " visite enregistrée") + (o.dateExtraction ? "   ·   Édité le " + o.dateExtraction : ""), { sz: 16 }), { align: "center", after: 120 }) +
        (rows.length ? santeTableXml(rows) : pp(rt("Aucune visite enregistrée à ce jour.", { sz: 17, i: 1 }), { align: "center", after: 60 }));
      var sectPr = "<w:sectPr>" +
        '<w:pgSz w:w="11906" w:h="16838"/>' +
        '<w:pgMar w:top="700" w:right="700" w:bottom="700" w:left="700" w:header="360" w:footer="360"/>' +
        "</w:sectPr>";
      return makeDocx({ body: body, sectPr: sectPr, media: [{ name: "logo.png", bytes: LOGO }] });
    }
    function pdfSante(o) {
      o = o || {};
      var rows = o.rows || [];
      var W = Math.round(21 * CM), H = Math.round(29.7 * CM);
      return loadImage(window.LOGO_DATA).then(function (img) {
        var pages = [], perPage = 22, chunks = [];
        if (!rows.length) chunks.push([]);
        for (var i = 0; i < rows.length; i += perPage) chunks.push(rows.slice(i, i + perPage));
        chunks.forEach(function (chunk, pi) {
          var pg = pageCanvas(W, H), ctx = pg.ctx, m = 1.2 * CM, y = m;
          drawLogo(ctx, img, (W - 3.6 * CM) / 2, y, 3.6); y += 3.6 * CM * img.height / img.width + 24;
          ctx.textAlign = "center"; ctx.fillStyle = "#000";
          ctx.font = "bold 27px Ubuntu, sans-serif"; ctx.fillText(santeTitre(), W / 2, y); y += 30;
          ctx.font = "14px Ubuntu, sans-serif";
          ctx.fillText("Établissement de formation professionnelle", W / 2, y); y += 22;
          ctx.font = "bold 16px Ubuntu, sans-serif";
          ctx.fillText(santeSousTitre(o), W / 2, y); y += 20;
          ctx.font = "13px Ubuntu, sans-serif";
          ctx.fillText(rows.length + (rows.length > 1 ? " visites enregistrées" : " visite enregistrée") +
            (o.dateExtraction ? "   ·   Édité le " + o.dateExtraction : "") +
            (chunks.length > 1 ? "   ·   page " + (pi + 1) + "/" + chunks.length : ""), W / 2, y); y += 22;

          var Wc = [30, 150, 78, 92, 66, 80, 104];
          var tot = Wc.reduce(function (a, b) { return a + b; }, 0);
          var px = Wc.map(function (w) { return w * (W - 2 * m) / tot; });
          var headH = 38, rowH = 26, x0 = m, x1 = W - m;
          ctx.strokeStyle = "#000"; ctx.lineWidth = 1;
          ctx.font = "bold 10px Ubuntu, sans-serif";
          var xa = x0;
          SANTE_HEADS.forEach(function (h, i) {
            ctx.textAlign = i === 0 || i === 4 ? "center" : "left";
            var tx = xa + (i === 0 || i === 4 ? px[i] / 2 : 4);
            ctx.fillText(h, tx, y + headH / 2 + 3);
            xa += px[i];
          });
          ctx.strokeRect(x0, y, x1 - x0, headH);
          xa = x0; for (var i2 = 1; i2 < px.length; i2++) { xa += px[i2 - 1]; ctx.beginPath(); ctx.moveTo(xa, y); ctx.lineTo(xa, y + headH); ctx.stroke(); }
          y += headH;
          ctx.font = "11px Ubuntu, sans-serif";
          chunk.forEach(function (r, idx) {
            var nom = String(r.nom || ""), ar = isAr(nom);
            ctx.strokeRect(x0, y, x1 - x0, rowH);
            xa = x0; for (var k = 1; k < px.length; k++) { xa += px[k - 1]; ctx.beginPath(); ctx.moveTo(xa, y); ctx.lineTo(xa, y + rowH); ctx.stroke(); }
            var cells = [String(pi * perPage + idx + 1), nom, r.cin || "", r.massar || "", r.date || "", r.motif || "", r.suite || ""];
            var xx = x0;
            cells.forEach(function (c, ci) {
              ctx.textAlign = ci === 0 ? "center" : (ci === 1 && ar ? "right" : "left");
              var tx = xx + (ci === 0 ? px[ci] / 2 : (ci === 1 && ar ? px[ci] - 4 : 4));
              ctx.fillText(String(c).slice(0, 46), tx, y + rowH / 2 + 4);
              xx += px[ci];
            });
            y += rowH;
          });
          ctx.textAlign = "left"; ctx.font = "10px Ubuntu, sans-serif";
          ctx.fillText("Document établi par le surveillant général — Abdelilah Asri, Établissement de formation professionnelle", x0, H - 0.9 * CM);
          pages.push({ w: W, h: H, data: jpegOf(pg.canvas) });
        });
        return pdfFromPages(pages, 595.28, 841.89);
      });
    }

    /* --------------------------------------------------------------- stage */
    var STAGE_W = [480, 2900, 1400, 1700, 2200, 1200, 1500, 1400, 2658];
    var STAGE_HEADS = ["N°", "Nom et prénom", "CIN", "Code Massar", "Entreprise", "Ville", "Période (du / au)", "Encadrant", "Observation"];

    function stagePeriode(r) {
      var a = r.du || "", b = r.au || "";
      if (!a && !b) return "";
      if (a && b) return a + " → " + b;
      return a || b;
    }
    function stageSousTitre(o) {
      var g = (o && o.groupe) || "";
      return "Année scolaire 2026/2027" + (g ? "   ·   Groupe " + g : "   ·   Tous les groupes");
    }
    function stageResumeXml(resume) {
      if (!resume || !resume.length) return "";
      var W = [2600, 1400, 1600, 1200, 1400];
      var heads = ["Groupe", "Effectif", "Avec stage", "%", "Reste"];
      var grid = W.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join("");
      var head = "<w:tr><w:trPr><w:trHeight w:val=\"280\"/><w:tblHeader/></w:trPr>" +
        heads.map(function (t, i) { return cellText(W[i], 1, t, { b: 1, sz: 15, align: i === 0 ? "left" : "center", shade: "EDEDED" }); }).join("") + "</w:tr>";
      var body = resume.map(function (r) {
        return "<w:tr><w:trPr><w:trHeight w:val=\"250\"/><w:cantSplit/></w:trPr>" +
          cellText(W[0], 1, r.groupe, { sz: 15 }) +
          cellText(W[1], 1, String(r.total), { sz: 15, align: "center" }) +
          cellText(W[2], 1, String(r.faits), { sz: 15, align: "center" }) +
          cellText(W[3], 1, r.pct + " %", { sz: 15, align: "center" }) +
          cellText(W[4], 1, String(r.reste), { sz: 15, align: "center" }) + "</w:tr>";
      }).join("");
      return "<w:tbl><w:tblPr>" + '<w:tblW w:w="8200" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/>' +
        tblBorders(6, "000000") + "</w:tblPr><w:tblGrid>" + grid + "</w:tblGrid>" + head + body + "</w:tbl>";
    }
    function stageTableXml(rows) {
      var W = STAGE_W;
      var grid = W.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join("");
      var head = "<w:tr><w:trPr><w:trHeight w:val=\"300\"/><w:tblHeader/></w:trPr>" +
        STAGE_HEADS.map(function (t, i) {
          return cellText(W[i], 1, t, { b: 1, sz: 15, align: i === 0 ? "center" : "left", shade: "EDEDED" });
        }).join("") + "</w:tr>";
      var body = rows.map(function (r, i) {
        var nom = String(r.nom || "");
        var ar = isAr(nom);
        return "<w:tr><w:trPr><w:trHeight w:val=\"260\"/><w:cantSplit/></w:trPr>" +
          cellText(W[0], 1, String(i + 1), { sz: 14, align: "center" }) +
          tc(W[1], 1, pp(rt(nom, { sz: 14 }), { align: ar ? "right" : "left", rtl: ar }), {}) +
          cellText(W[2], 1, r.cin || "", { sz: 14 }) +
          cellText(W[3], 1, r.massar || "", { sz: 14 }) +
          cellText(W[4], 1, r.entreprise || "", { sz: 14 }) +
          cellText(W[5], 1, r.ville || "", { sz: 14 }) +
          cellText(W[6], 1, stagePeriode(r), { sz: 14, align: "center" }) +
          cellText(W[7], 1, r.encadrant || "", { sz: 14 }) +
          cellText(W[8], 1, r.obs || "", { sz: 14 }) + "</w:tr>";
      }).join("");
      var total = W.reduce(function (a, b) { return a + b; }, 0);
      return "<w:tbl><w:tblPr>" +
        '<w:tblW w:w="' + total + '" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/>' +
        tblBorders(6, "000000") +
        '<w:tblCellMar><w:top w:w="20" w:type="dxa"/><w:bottom w:w="20" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar>' +
        "</w:tblPr><w:tblGrid>" + grid + "</w:tblGrid>" + head + body + "</w:tbl>";
    }
    function docxStage(o) {
      o = o || {};
      var rows = o.rows || [], resume = o.resume || [];
      var body = pp(santeLogoRun(), { align: "center", after: 60 }) +
        pp(rt("SUIVI DES STAGES", { b: 1, sz: 26 }), { align: "center", after: 40 }) +
        pp(rt("Établissement de formation professionnelle", { sz: 17 }), { align: "center", after: 20 }) +
        pp(rt(stageSousTitre(o), { sz: 18, b: 1 }), { align: "center", after: 20 }) +
        pp(rt(rows.length + (rows.length > 1 ? " stagiaires placés" : " stagiaire placé") + (o.dateExtraction ? "   ·   Édité le " + o.dateExtraction : ""), { sz: 16 }), { align: "center", after: 140 });
      if (resume.length) {
        body += pp(rt("Avancement par groupe", { b: 1, sz: 17 }), { align: "left", after: 60 }) +
          stageResumeXml(resume) + pp(rt("", { sz: 10 }), { after: 60 });
      }
      body += pp(rt("Liste détaillée", { b: 1, sz: 17 }), { align: "left", after: 60 });
      body += rows.length ? stageTableXml(rows)
        : pp(rt("Aucun stage enregistré à ce jour.", { sz: 17, i: 1 }), { align: "center", after: 60 });
      var sectPr = "<w:sectPr>" +
        '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>' +
        '<w:pgMar w:top="700" w:right="700" w:bottom="700" w:left="700" w:header="360" w:footer="360"/>' +
        "</w:sectPr>";
      return makeDocx({ body: body, sectPr: sectPr, media: [{ name: "logo.png", bytes: LOGO }] });
    }
    function pdfStage(o) {
      o = o || {};
      var rows = o.rows || [], resume = o.resume || [];
      var W = Math.round(29.7 * CM), H = Math.round(21 * CM);
      return loadImage(window.LOGO_DATA).then(function (img) {
        var pages = [], perPage = 16, chunks = [];
        if (!rows.length) chunks.push([]);
        for (var i = 0; i < rows.length; i += perPage) chunks.push(rows.slice(i, i + perPage));
        chunks.forEach(function (chunk, pi) {
          var pg = pageCanvas(W, H), ctx = pg.ctx, m = 1.1 * CM, y = m;
          drawLogo(ctx, img, (W - 3.0 * CM) / 2, y, 3.0); y += 3.0 * CM * img.height / img.width + 18;
          ctx.textAlign = "center"; ctx.fillStyle = "#000";
          ctx.font = "bold 24px Ubuntu, sans-serif"; ctx.fillText("SUIVI DES STAGES", W / 2, y); y += 26;
          ctx.font = "13px Ubuntu, sans-serif";
          ctx.fillText("Établissement de formation professionnelle", W / 2, y); y += 20;
          ctx.font = "bold 15px Ubuntu, sans-serif";
          ctx.fillText(stageSousTitre(o), W / 2, y); y += 18;
          ctx.font = "12px Ubuntu, sans-serif";
          ctx.fillText(rows.length + (rows.length > 1 ? " stagiaires placés" : " stagiaire placé") +
            (o.dateExtraction ? "   ·   Édité le " + o.dateExtraction : "") +
            (chunks.length > 1 ? "   ·   page " + (pi + 1) + "/" + chunks.length : ""), W / 2, y); y += 20;

          if (pi === 0 && resume.length) {
            ctx.textAlign = "left"; ctx.font = "bold 11px Ubuntu, sans-serif";
            ctx.fillText("Avancement par groupe", m, y + 9); y += 16;
            var cols = 3, cw = (W - 2 * m) / cols, perCol = Math.ceil(resume.length / cols);
            var yTop = y;
            resume.forEach(function (r, ri) {
              var cx = m + Math.floor(ri / perCol) * cw, cy = yTop + (ri % perCol) * 14;
              ctx.textAlign = "left"; ctx.font = "10px Ubuntu, sans-serif";
              ctx.fillStyle = "#000";
              ctx.fillText(r.groupe + " : " + r.faits + "/" + r.total, cx, cy + 9);
              ctx.fillStyle = r.pct >= 66 ? "#1f7a4d" : (r.pct >= 33 ? "#a86a00" : "#a33333");
              ctx.fillText(r.pct + " %", cx + cw * 0.52, cy + 9);
              ctx.fillStyle = "#000";
              ctx.fillText("reste " + r.reste, cx + cw * 0.68, cy + 9);
            });
            y = yTop + perCol * 14 + 10;
          }

          var Wc = [26, 168, 84, 100, 128, 70, 96, 84, 132];
          var tot = Wc.reduce(function (a, b) { return a + b; }, 0);
          var px = Wc.map(function (w) { return w * (W - 2 * m) / tot; });
          var headH = 34, rowH = 24, x0 = m, x1 = W - m;
          ctx.strokeStyle = "#000"; ctx.lineWidth = 1;
          ctx.font = "bold 9px Ubuntu, sans-serif";
          var xa = x0;
          STAGE_HEADS.forEach(function (h, i) {
            ctx.textAlign = i === 0 ? "center" : "left";
            ctx.fillText(h, xa + (i === 0 ? px[i] / 2 : 3), y + headH / 2 + 3);
            xa += px[i];
          });
          ctx.strokeRect(x0, y, x1 - x0, headH);
          xa = x0; for (var i2 = 1; i2 < px.length; i2++) { xa += px[i2 - 1]; ctx.beginPath(); ctx.moveTo(xa, y); ctx.lineTo(xa, y + headH); ctx.stroke(); }
          y += headH;
          ctx.font = "9px Ubuntu, sans-serif";
          chunk.forEach(function (r, idx) {
            var nom = String(r.nom || ""), ar = isAr(nom);
            ctx.strokeRect(x0, y, x1 - x0, rowH);
            xa = x0; for (var k = 1; k < px.length; k++) { xa += px[k - 1]; ctx.beginPath(); ctx.moveTo(xa, y); ctx.lineTo(xa, y + rowH); ctx.stroke(); }
            var cells = [String(pi * perPage + idx + 1), nom, r.cin || "", r.massar || "", r.entreprise || "", r.ville || "", stagePeriode(r), r.encadrant || "", r.obs || ""];
            var xx = x0;
            cells.forEach(function (c, ci) {
              ctx.textAlign = ci === 0 ? "center" : (ci === 1 && ar ? "right" : "left");
              var tx = xx + (ci === 0 ? px[ci] / 2 : (ci === 1 && ar ? px[ci] - 3 : 3));
              ctx.fillText(String(c).slice(0, 40), tx, y + rowH / 2 + 3);
              xx += px[ci];
            });
            y += rowH;
          });
          ctx.textAlign = "left"; ctx.font = "9px Ubuntu, sans-serif";
          ctx.fillText("Document établi par le surveillant général — Abdelilah Asri, Établissement de formation professionnelle", x0, H - 0.8 * CM);
          pages.push({ w: W, h: H, data: jpegOf(pg.canvas) });
        });
        return pdfFromPages(pages, 841.89, 595.28);
      });
    }

    window.Fiches = {
      groupes: GROUPES,
      groupeInfo: groupeInfo,
      personnesDe: personnesDe,
      lundiProchain: lundiProchain,
      semaineNum: semaineNum,
      frDate: frDate,
      feuilleData: feuilleData,
      niveauTexte: niveauTexte,
      attestationChamps: attestationChamps,
      internesGroupes: internesGroupes,
      internesRows: internesRows,
      interneObs: interneObs,
      docxAbsence: docxAbsence,
      pdfAbsence: pdfAbsence,
      docxInternes: docxInternes,
      pdfInternes: pdfInternes,
      docxStage: docxStage,
      pdfStage: pdfStage,
      docxSante: docxSante,
      pdfSante: pdfSante,
      docxAttestations: docxAttestations,
      pdfAttestations: pdfAttestations,
      enteteBytes: function () {
        var b64 = String(window.ENTETE_IMAGE || "").split(",")[1] || "";
        if (!b64) return null;
        var bin = atob(b64), out = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
      }
    };
  })();
