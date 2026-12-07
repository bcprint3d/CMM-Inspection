/* Direct PDF export, independent of browser print-dialog support. */
function reportCellText(cell) {
  const inputs = [...cell.querySelectorAll('input,textarea')];
  if (inputs.length && inputs.every(input=>!input.value.trim())) return '-';
  const clone = cell.cloneNode(true);
  clone.querySelectorAll('input,select,textarea').forEach(input => {
    const value = input.tagName === 'SELECT' ? input.selectedOptions[0]?.textContent || '' : input.value;
    input.replaceWith(document.createTextNode(value || '-'));
  });
  return clone.textContent.replace(/\s+/g, ' ').trim().replace(/—/g, '-').replace(/−/g, '-');
}
let generatedReportUrl = null;
function generateReportPdf() {
  const button = document.getElementById('print');
  const status = document.getElementById('reportStatus');
  const table = document.querySelector('#output table');
  if (!table || !table.tBodies[0]?.rows.length) {
    status.textContent = 'Load and analyze a CMM report before generating a PDF.';
    return;
  }
  button.disabled = true;
  status.textContent = 'Generating PDF...';
  try {
    if (!window.jspdf?.jsPDF) throw new Error('PDF export could not load. Refresh the page and try again.');
    updateInspectionTotals();
    const doc = new window.jspdf.jsPDF({orientation:'portrait', unit:'pt', format:'letter'});
    const navy = [25,59,92], margin = 24;
    doc.setProperties({title:'CMM Inspection Report',subject:document.getElementById('partNumber').value || 'Inspection results'});
    const heading = (title) => {
      doc.setFillColor(...navy);doc.rect(0,0,612,62,'F');
      doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(12);
      doc.text('RAPID WATERJET DESIGN',margin,24);doc.setFontSize(14);doc.text(title,margin,46);
      doc.setTextColor(23,36,51);
    };
    const options = {theme:'grid',margin:{left:margin,right:margin,top:78,bottom:32},styles:{font:'helvetica',fontSize:8,cellPadding:5,overflow:'linebreak'},headStyles:{fillColor:navy},rowPageBreak:'avoid'};
    const fields = [...document.querySelectorAll('.panel .field')].map(field=>[field.querySelector('label')?.textContent || '',field.querySelector('input')?.value || '-']);
    const metadata=[];for(let i=0;i<fields.length;i+=2)metadata.push([...fields[i],...(fields[i+1]||['',''])]);
    doc.autoTable({...options,startY:74,body:metadata,tableWidth:564,willDrawPage(){heading('IN PROCESS INSPECTION REPORT');},columnStyles:{0:{cellWidth:100,fontStyle:'bold'},1:{cellWidth:182},2:{cellWidth:100,fontStyle:'bold'},3:{cellWidth:182}}});
    const keep=[1,2,3,4,6,7,8,9,10,11,12];
    const head=keep.map(i=>table.tHead.rows[0].cells[i].textContent.trim());
    head[0]='Feature\nNo.';
    const body=[...table.tBodies[0].rows].map(row=>keep.map(i=>reportCellText(row.cells[i])));
    const widths=[32,61,62,63,45,45,45,45,45,70,51];
    const columns=Object.fromEntries(widths.map((width,index)=>[index,{cellWidth:width,halign:index<4?'left':'center'}]));
    doc.autoTable({...options,startY:doc.lastAutoTable.finalY+14,head:[head],body,styles:{...options.styles,fontSize:7,cellPadding:3},columnStyles:columns,
      didParseCell(data){if(data.section==='body'&&data.column.index===10){const text=data.cell.raw;if(text==='PASS'){data.cell.styles.fillColor=[231,245,235];data.cell.styles.textColor=[0,132,61]}else if(text==='FAIL'||text==='INVALID'){data.cell.styles.fillColor=[253,233,233];data.cell.styles.textColor=[215,25,32]}}},
      willDrawPage(){if(doc.getCurrentPageInfo().pageNumber>1)heading('IN PROCESS INSPECTION REPORT');}
    });
    doc.addPage();
    const summary=[];
    document.querySelectorAll('#finalInspection .field').forEach(field=>{
      const group=field.closest('.certBlock')?.querySelector('.finalSubhead')?.textContent || '';
      summary.push([(group?group+' - ':'')+(field.querySelector('label')?.textContent || ''),field.querySelector('input,textarea')?.value || '-']);
    });
    const disposition=document.querySelector('input[name="overallDisposition"]:checked');
    summary.splice(8,0,['Overall Disposition',disposition?document.querySelector(`label[for="${disposition.id}"]`).textContent:'Not selected']);
    doc.autoTable({...options,startY:76,body:summary,columnStyles:{0:{cellWidth:175,fontStyle:'bold'}},willDrawPage(){heading('FINAL INSPECTION SUMMARY');}});
    const pages=doc.getNumberOfPages();
    for(let page=1;page<=pages;page++){
      doc.setPage(page);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(82,96,109);
      doc.text('All dimensions in inches',margin,775);doc.text(`Page ${page} of ${pages}`,588,775,{align:'right'});
    }
    const parts=['CMM_Report',safeFilePart(document.getElementById('partNumber').value),safeFilePart(document.getElementById('jobNumber').value),safeFilePart(document.getElementById('inspectionDate').value)].filter(Boolean);
    const filename=parts.join('_')+'.pdf';
    const url=URL.createObjectURL(doc.output('blob'));
    if(generatedReportUrl)URL.revokeObjectURL(generatedReportUrl);
    generatedReportUrl=url;
    const download=document.getElementById('downloadGeneratedPdf');
    const open=document.getElementById('openGeneratedPdf');
    download.href=url;download.download=filename;open.href=url;
    document.getElementById('openReportInBrowser').href='https://cmm-report-generator.brandon-copp-2738.chatgpt.site/#report='+encodeURIComponent(JSON.stringify(serializeReport()));
    document.getElementById('reportDownload').hidden=false;
    status.textContent='PDF ready. Use Download PDF or Open PDF below. If ChatGPT blocks downloads, choose Open report in browser; your current report and edits will be carried over.';
    doc.save(filename);
  } catch(error) {
    console.error('PDF generation failed',error);
    status.textContent=error.message || 'Unable to generate the PDF. Refresh the page and try again.';
  } finally {button.disabled=false;}
}
