const labels={"water":"喝水","readyMilk":"水奶","expressed":"母乳瓶喂"}
const typeOf=kind=>Object.keys(labels).find(key=>labels[key]===kind)
module.exports={labels,typeOf}
