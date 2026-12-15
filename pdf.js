// One locally rendered JPEG per A4 page keeps Japanese fonts independent of the PDF viewer.
function pdfFile(images, width, height) {
  const pieces = [];
  const offsets = [0];
  const encoder = new TextEncoder();
  let size = 0;
  function write(data) {
    const bytes = typeof data === "string" ? encoder.encode(data) : data;
    pieces.push(bytes);
    size += bytes.length;
  }
  function object(id, content, stream) {
    offsets[id] = size;
    write(id + " 0 obj\n<< " + content);
    if (stream) {
      write(" /Length " + stream.length + " >>\nstream\n");
      write(stream);
      write("\nendstream");
    } else write(" >>");
    write("\nendobj\n");
  }
  write("%PDF-1.4\n");
  object(1, "/Type /Catalog /Pages 2 0 R");
  const kids = images.map((_, i) => (3 + 3*i) + " 0 R").join(" ");
  object(2, "/Type /Pages /Count " + images.length + " /Kids [" + kids + "]");
  images.forEach((image, i) => {
    const page = 3 + 3*i;
    object(page, "/Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im " +
      (page+1) + " 0 R >> >> /Contents " + (page+2) + " 0 R");
    object(page+1, "/Type /XObject /Subtype /Image /Width " + width + " /Height " + height +
      " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode", image);
    object(page+2, "", encoder.encode("q 595 0 0 842 0 0 cm /Im Do Q"));
  });
  const start = size;
  write("xref\n0 " + offsets.length + "\n0000000000 65535 f \n");
  for (const offset of offsets.slice(1)) write(String(offset).padStart(10,"0") + " 00000 n \n");
  write("trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF\n");
  return new Blob(pieces, { type: "application/pdf" });
}

function reportPage(title, subtitle, purpose) {
  const canvas = document.createElement("canvas");
  canvas.width = 1488;
  canvas.height = 2105;
  const ctx = canvas.getContext("2d");
  ctx.scale(2,2);
  const images = [];
  const bottom = 990;
  const ink = "#163832", green = "#075b50";
  let y, heading, pending = false, minimum = 0;
  function font(size, bold) {
    ctx.font = (bold ? "bold " : "") + size + 'px "Yu Gothic UI","Hiragino Sans","Noto Sans CJK JP",sans-serif';
  }
  function text(value,x,top,size=14,color=ink,bold=false,max=emptyWidth(x)) {
    font(size,bold);
    ctx.fillStyle = color;
    ctx.textBaseline = "top";
    ctx.fillText(String(value),x,top,Math.max(1,max));
  }
  function emptyWidth(x) { return ctx.textAlign === "center" ? 660 : 702-x; }
  function wrap(value,width,size,bold=false) {
    font(size,bold);
    const lines = [];
    for (const part of String(value).split(/\r\n?|\n/)) {
      let line = "";
      for (const c of part) {
        if (line && ctx.measureText(line+c).width > width) {
          lines.push(line);
          line = "";
        }
        line += c;
      }
      lines.push(line);
    }
    return lines;
  }
  function capture() {
    const encoded = canvas.toDataURL("image/jpeg",0.94);
    if (!encoded.startsWith("data:image/jpeg")) throw new Error("PDFの画像を作成できません。");
    images.push(Uint8Array.from(atob(encoded.split(",")[1]),c=>c.charCodeAt(0)));
  }
  function next() {
    if (y !== undefined) capture();
    ctx.fillStyle = "white";
    ctx.fillRect(0,0,744,1053);
    ctx.textAlign = "left";
    ctx.fillStyle = green;
    ctx.fillRect(42,41,5,27);
    text("CRT   /   " + title,57,40,23,green,true,475);
    ctx.textAlign = "right";
    text(purpose,702,46,15,green,true,164);
    ctx.textAlign = "left";
    y = 79;
    for (const line of wrap(subtitle,658,15,true)) {
      text(line,42,y,15,ink,true);
      y += 21;
    }
    y += 10;
    ctx.fillStyle = "#b2cbc3";
    ctx.fillRect(42,997,660,1);
    text("CRT    /    訓練・補助評価記録　　標準化検査ではありません",42,1006,12);
    text("P. " + (images.length+1),641,1005,13,green,true);
  }
  // Defer headings until the first row is measured. Repeat on every continuation.
  function section(value, reserve = 0) { heading = value; pending = true; minimum = reserve; }
  function banner(continued) {
    ctx.fillStyle = "#e4f2ee";
    ctx.fillRect(42,y,660,31);
    text(heading + (continued ? "（続き）" : ""),52,y+6,16,green,true,636);
    y += 37;
    pending = false;
  }
  function space(height) {
    if (y + (pending ? 37 + Math.max(minimum,height) : height) > bottom) {
      next();
      if (heading) banner(!pending);
    } else if (pending) banner(false);
    const top = y;
    y += height;
    return top;
  }
  function paragraph(value,size=14,color=ink,bold=false) {
    const lines = wrap(value,650,size,bold);
    const step = size+6;
    for (let i=0;i<lines.length;i+=34) {
      const block = lines.slice(i,i+34);
      const top = space(step*block.length+5);
      block.forEach((line,n)=>text(line,46,top+n*step,size,color,bold));
    }
  }
  function metrics(pairs) {
    for (let i=0;i<pairs.length;i+=2) {
      const cells = pairs.slice(i,i+2).map(([key,value])=>[wrap(key,145,13),wrap(value,158,14,true)]);
      const length = Math.max(...cells.flat().map(lines=>lines.length));
      if (length>34) {
        for (const [key,value] of pairs.slice(i,i+2)) paragraph(key+"　"+value);
        continue;
      }
      const height = length*19+7;
      const top = space(height);
      if (i%4===0) {
        ctx.fillStyle = "#f3f7f6";
        ctx.fillRect(42,top,660,height);
      }
      cells.forEach(([keys,values],j)=>{
        const x = 49+j*330;
        keys.forEach((s,n)=>text(s,x,top+5+n*19,13));
        values.forEach((s,n)=>text(s,x+152,top+4+n*19,14,green,true,158));
      });
    }
    y += 6;
  }
  function row(index,value) {
    const lines = wrap(value,605,14);
    // Keep normal rows intact and split exceptionally long notes into safe blocks.
    for (let n=0;n<lines.length;n+=34) {
      const block = lines.slice(n,n+34);
      const height = block.length*20+10;
      const top = space(height);
      ctx.fillStyle = index%2 ? "#fff" : "#f3f7f6";
      ctx.fillRect(42,top,660,height);
      text(n ? "続" : index,50,top+5,13,green,true,33);
      block.forEach((line,i)=>text(line,89,top+5+i*20,14));
    }
  }
  function finish() {
    capture();
    const file = pdfFile(images,canvas.width,canvas.height);
    canvas.width = canvas.height = 0;
    return file;
  }
  next();
  return {ctx,text,section,paragraph,space,metrics,row,finish};
}
