const pageWidth = 595;
const pageHeight = 842;
const margin = 42;
const right = pageWidth - margin;
const ink = '#291b23';
const muted = '#62555d';
const brand = '#58243c';
const rule = '#ddd4da';
const grid = '#baacb4';
const headingFill = '#eee6eb';
const fontFamily = 'Arial, "Nirmala UI", "Noto Sans", sans-serif';
const rupees = new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const orderDate = new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'});
const encoder = new TextEncoder();
const winAnsi = new Map(Array.from(new TextDecoder('windows-1252')
  .decode(Uint8Array.from({length:256},(_,index)=>index)),
  (character,index)=>[character,index.toString(16).padStart(2,'0')]));

function pdfText(text) {
  const bytes = Array.from(text,character=>winAnsi.get(character));
  return bytes.includes(undefined) ? null : '<'+bytes.join('')+'>';
}

function rgb(color) {
  return color.slice(1).match(/../g).map(part=>Number.parseInt(part,16)/255).join(' ');
}

const smallNumbers = ['zero','one','two','three','four','five','six','seven','eight','nine','ten',
  'eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const tens = ['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
const denominations = [[10_000_000,'crore'],[100_000,'lakh'],[1000,'thousand'],[100,'hundred']];

function indianNumber(value) {
  if (value<20) return smallNumbers[value];
  if (value<100) return tens[Math.floor(value/10)]+(value%10?'-'+smallNumbers[value%10]:'');
  const [unit,label] = denominations.find(([unit])=>value>=unit);
  const remainder = value%unit;
  return indianNumber(Math.floor(value/unit))+' '+label+(remainder?' '+indianNumber(remainder):'');
}

function amountInWords(paise) {
  const whole = Math.floor(paise/100);
  const fraction = paise%100;
  const amount = indianNumber(whole)+(whole===1?' rupee':' rupees')+
    (fraction?' and '+indianNumber(fraction)+(fraction===1?' paisa':' paise'):'')+' only';
  return amount[0].toUpperCase()+amount.slice(1);
}

// The document uses standard PDF fonts and small image runs for glyphs outside WinAnsi.
function writePdf(pages,title) {
  const objects = [null,[],[],
    ['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'],
    ['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>']
  ];
  const add = (...parts) => objects.push(parts)-1;
  const stream = (bytes,attributes='') => add(
    '<< '+attributes+' /Length '+bytes.length+' >>\nstream\n',bytes,'\nendstream'
  );
  const pageIds = pages.map(page => {
    const content = stream(encoder.encode(page.commands.join('\n')));
    const images = page.images.map(({bytes,width,height},index) => {
      const id = stream(bytes,'/Type /XObject /Subtype /Image /Width '+width+' /Height '+height+
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode');
      return '/I'+index+' '+id+' 0 R';
    });
    return add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+pageWidth+' '+pageHeight+
      '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << '+images.join(' ')+
      ' >> >> /Contents '+content+' 0 R >>');
  });
  objects[1] = ['<< /Type /Catalog /Pages 2 0 R >>'];
  objects[2] = ['<< /Type /Pages /Kids ['+pageIds.map(id=>id+' 0 R').join(' ')+'] /Count '+pageIds.length+' >>'];
  const info = add('<< /Title '+pdfText(title)+' >>');
  const chunks = [];
  let offset = 0;
  function append(value) {
    const bytes = typeof value==='string' ? encoder.encode(value) : value;
    chunks.push(bytes);
    offset += bytes.length;
  }
  append('%PDF-1.4\n');
  const offsets = ['0000000000 65535 f \n'];
  objects.slice(1).forEach((parts,index) => {
    offsets.push(String(offset).padStart(10,'0')+' 00000 n \n');
    append(index+1+' 0 obj\n');
    parts.forEach(append);
    append('\nendobj\n');
  });
  const xref = offset;
  append('xref\n0 '+objects.length+'\n'+offsets.join('')+'trailer\n<< /Size '+objects.length+
    ' /Root 1 0 R /Info '+info+' 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
  return new Blob(chunks,{type:'application/pdf'});
}

export function createReceipt(order) {
  const measure = document.createElement('canvas').getContext('2d');
  const font = (size,bold=false) => (bold?'bold ':'')+size+'px '+fontFamily;
  function width(text,size,bold=false) {
    measure.font = font(size,bold);
    return measure.measureText(text).width;
  }

  let page;
  const pages = [];
  function text(value,x,y,{size=10,bold=false,color=ink,align='left'}={}) {
    const line = String(value ?? '');
    if (!line) return;
    const length = width(line,size,bold);
    const left = align==='right' ? x-length : x;
    const encoded = pdfText(line);
    if (encoded !== null) {
      page.commands.push('BT /'+(bold?'F2':'F1')+' '+size+' Tf '+rgb(color)+' rg 1 0 0 1 '+
        left+' '+(pageHeight-y)+' Tm '+encoded+' Tj ET');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil((length+3)*3);
    canvas.height = Math.ceil(size*1.6*3);
    const painter = canvas.getContext('2d');
    painter.scale(3,3);
    painter.fillStyle = '#ffffff';
    painter.fillRect(0,0,canvas.width/3,canvas.height/3);
    painter.font = font(size,bold);
    painter.fillStyle = color;
    painter.fillText(line,1,size*1.14);
    const name = '/I'+page.images.length;
    const jpeg = atob(canvas.toDataURL('image/jpeg',.95).split(',')[1]);
    page.images.push({bytes:Uint8Array.from(jpeg,c=>c.charCodeAt(0)),width:canvas.width,height:canvas.height});
    page.commands.push('q '+(canvas.width/3)+' 0 0 '+(canvas.height/3)+' '+(left-1)+' '+
      (pageHeight-y+size*1.14-canvas.height/3)+' cm '+name+' Do Q');
  }
  function box(x,y,w,h,color) {
    page.commands.push(rgb(color)+' rg '+x+' '+(pageHeight-y-h)+' '+w+' '+h+' re f');
  }
  function wrap(value,max,size) {
    const lines = [];
    let current = '';
    for (const word of String(value ?? '').trim().split(/\s+/u)) {
      if (!word) continue;
      const candidate = current ? current+' '+word : word;
      if (width(candidate,size)<=max) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      current = '';
      for (const character of word) {
        if (current && width(current+character,size)>max) {
          lines.push(current);
          current = '';
        }
        current += character;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  const title = order.paid ? 'Order receipt' : 'Order summary';
  const money = paise => rupees.format(paise/100);
  const date = orderDate.format(new Date(order.created_at.replace(' ','T')+'Z'));
  const columns = [margin,70,312,378,410,479,right];
  const descriptionX = columns[1]+7;
  const descriptionWidth = columns[2]-descriptionX-8;
  const headerLabels = ['No.','Description','Unit price','Qty','GST','Total (INR)'];
  const words = wrap(amountInWords(order.total),right-margin-20,10);
  const wordsHeight = 30+words.length*14;
  const totalsHeight = 30+24+24+28+wordsHeight+(order.discount?24:0);
  let cursor;

  function newPage() {
    page = {commands:[],images:[]};
    pages.push(page);
    text('Sunshine Sarees',margin,65,{size:25,bold:true,color:brand});
    text(title.toUpperCase(),right,55,{size:15,bold:true,align:'right'});
    text('Customer copy  |  Order '+order.reference,right,73,{size:9,align:'right',color:muted});
    box(margin,90,right-margin,1,brand);
    cursor = 111;
  }
  function gridRow(height,sections=columns) {
    for (const x of sections) box(x,cursor,.7,height,grid);
    box(margin,cursor+height,right-margin+.7,.7,grid);
  }
  function tableHeader() {
    box(margin,cursor,right-margin,26,headingFill);
    box(margin,cursor,right-margin+.7,.7,grid);
    gridRow(26);
    headerLabels.forEach((label,index)=>text(label,columns[index]+6,cursor+17,{size:9,bold:true}));
    cursor += 26;
  }
  newPage();
  const delivery = order.delivery;
  const contact = [order.email,order.phone || delivery.phone].filter(Boolean);
  const address = [delivery.name,delivery.line1,delivery.line2,
    [delivery.city,delivery.region,delivery.postal_code].filter(Boolean).join(', '),
    delivery.country==='IN'?'India':delivery.country].filter(Boolean);
  function detailBlock(label,fields,y) {
    text(label,right,y,{size:9,bold:true,align:'right'});
    let lineY = y+16;
    for (const field of fields) {
      for (const line of wrap(field,285,10)) {
        text(line,right,lineY,{align:'right'});
        lineY += 14;
      }
    }
    return lineY;
  }
  text('Sold by',margin,cursor,{size:10,bold:true});
  text('Sunshine Sarees',margin,cursor+17,{size:11,bold:true});
  text('sunshinesarees.in',margin,cursor+32);
  const shippingY = contact.length ? detailBlock('Order contact',contact,cursor)+8 : cursor;
  const detailsEnd = Math.max(cursor+55,detailBlock('Shipping address',address,shippingY));
  cursor = detailsEnd+8;
  text('Order number: '+order.reference,margin,cursor,{size:10,bold:true});
  text('Order date: '+date,margin,cursor+16);
  text('Payment status',right,cursor,{size:10,bold:true,align:'right'});
  text(order.paid?'Paid online':'Cash on delivery - payment due',right,cursor+16,{align:'right'});
  cursor += 33;
  tableHeader();

  for (const [index,item] of order.items.entries()) {
    const description = wrap(item.title,descriptionWidth,10);
    const variant = wrap(item.variant_name,descriptionWidth,9);
    const height = Math.max(30,(description.length+variant.length)*14+14);
    const tail = index===order.items.length-1 ? totalsHeight : 0;
    if (cursor+height+tail>751) { newPage(); tableHeader(); }
    gridRow(height);
    let lineY = cursor+17;
    text(index+1,columns[1]-7,lineY,{align:'right'});
    for (const line of description) {
      text(line,descriptionX,lineY);
      lineY += 14;
    }
    for (const line of variant) {
      text(line,descriptionX,lineY,{size:9,color:muted});
      lineY += 14;
    }
    text(money(item.amount),columns[3]-7,cursor+17,{align:'right'});
    text(item.quantity,columns[4]-7,cursor+17,{align:'right'});
    text('Not charged',columns[5]-7,cursor+17,{size:9,align:'right'});
    text(money(item.amount*item.quantity),right-8,cursor+17,{align:'right'});
    cursor += height;
  }

  gridRow(30);
  text('Shipping charges',descriptionX,cursor+18);
  text('Not charged',columns[5]-7,cursor+18,{size:9,align:'right'});
  text(money(order.shipping),right-8,cursor+18,{align:'right'});
  cursor += 30;

  function totalRow(label,value,height,highlight=false) {
    if (highlight) box(margin,cursor,right-margin,height,headingFill);
    gridRow(height,[margin,columns[5],right]);
    text(label,margin+9,cursor+16,{bold:highlight});
    text(value,right-8,cursor+16,{bold:highlight,align:'right'});
    cursor += height;
  }
  totalRow('Items subtotal',money(order.subtotal),24);
  if (order.discount) totalRow('Discount ('+order.coupon+')','-'+money(order.discount),24);
  totalRow('GST total','Not charged',24);
  totalRow(order.paid?'Total paid (INR)':'Total due on delivery (INR)',money(order.total),28,true);
  gridRow(wordsHeight,[margin,right]);
  text('Amount in words',margin+9,cursor+16,{bold:true});
  words.forEach((line,index)=>text(line,margin+9,cursor+32+index*14));

  pages.forEach((entry,index) => {
    page = entry;
    box(margin,775,right-margin,.7,rule);
    text('Order ID '+order.id,margin,796,{size:8,color:muted});
    text((index+1)+' / '+pages.length,right,796,{size:8,color:muted,align:'right'});
  });
  return writePdf(pages,'Sunshine Sarees '+title+' '+order.reference);
}

export function downloadReceipt(order) {
  const url = URL.createObjectURL(createReceipt(order));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Sunshine-Sarees-Order-'+order.reference+'.pdf';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60_000);
}
