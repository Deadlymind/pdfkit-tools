/** Tells the next visit, before anything is drawn, that the samples will not stay. */
export const mark = "pdfkit.desk";
/** Runs before the page is drawn. The sample stays out of sight until the desk of the last visit is back. */
export const early = `try{if(localStorage.getItem("${mark}")){document.documentElement.dataset.desk="own";setTimeout(function(){delete document.documentElement.dataset.desk},3000)}}catch(e){}`;
