// 布局算法冒烟测试：验证横向树布局的坐标合理性
const NODE_W=200,NODE_H=44,H_GAP=56,V_GAP=12;
function mkTree(){
  // root -> [A, B]; A -> [A1, A2]
  let c=0; const id=()=>"n"+(++c);
  const nodes={};
  const root=id(); nodes[root]={id:root,text:"R",parentId:null,childIds:[],collapsed:false,done:false};
  const A=id(); nodes[A]={id:A,text:"A",parentId:root,childIds:[],collapsed:false,done:false};
  const B=id(); nodes[B]={id:B,text:"B",parentId:root,childIds:[],collapsed:false,done:false};
  nodes[root].childIds=[A,B];
  const A1=id(); nodes[A1]={id:A1,text:"A1",parentId:A,childIds:[],collapsed:false,done:false};
  const A2=id(); nodes[A2]={id:A2,text:"A2",parentId:A,childIds:[],collapsed:false,done:false};
  nodes[A].childIds=[A1,A2];
  return {rootId:root,nodes};
}
function visibleChildren(s,id){const n=s.nodes[id];if(!n||n.collapsed)return[];return n.childIds;}
function layout(state,focusId){
  const out=[],edges=[],byId={};const rootId=focusId&&state.nodes[focusId]?focusId:state.rootId;let cur=0;
  function place(id,depth){
    const kids=visibleChildren(state,id);const x=depth*(NODE_W+H_GAP);let cy;
    if(kids.length===0){const y=cur;cur+=NODE_H+V_GAP;cy=y+NODE_H/2;}
    else{const cc=[];for(const k of kids)cc.push(place(k,depth+1));cy=(cc[0]+cc[cc.length-1])/2;}
    out.push({id,x,y:cy-NODE_H/2});byId[id]={id,x,y:cy-NODE_H/2,width:NODE_W,height:NODE_H};
    for(const k of kids)edges.push({id:id+"-"+k,source:id,target:k});
    return cy;
  }
  place(rootId,0);return{nodes:out,edges,byId};
}
let pass=0,fail=0;const assert=(n,c)=>{c?(pass++,console.log("  ✓",n)):(fail++,console.log("  ✗ FAIL:",n));};
const t=mkTree();
const L=layout(t,null);
const byId=L.byId;
assert("节点数=5",L.nodes.length===5);
assert("边数=4",L.edges.length===4);
assert("root 深度0 x=0",byId[t.rootId].x===0);
assert("A/B 深度1 x=256",byId["n2"].x===256&&byId["n3"].x===256);
assert("A1/A2 深度2 x=512",byId["n4"].x===512&&byId["n5"].x===512);
// 叶子垂直不重叠：A1 在 A2 之上
assert("A1 在 A2 之上(y更小)",byId["n4"].y < byId["n5"].y);
// 父居中于首末孩子：A 的 y 在 A1/A2 中间
const ay=byId["n2"].y,a1=byId["n4"].y,a2=byId["n5"].y;
assert("父A居中于子节点",Math.abs(ay-(a1+a2)/2)<0.01);
// 折叠后：A 的子不出现，边数减少
t.nodes["n2"].collapsed=true;
const L2=layout(t,null);
assert("折叠A后节点数=3(root,A,B)",L2.nodes.length===3);
assert("折叠A后边数=2(root-A,root-B,A的子边隐藏)",L2.edges.length===2);
// Super Focus：focus 到 A，只布局 A 子树
const L3=layout(mkTree(),"n2");
assert("focus=A 只含A子树(3节点)",L3.nodes.length===3);
assert("focus=A 的根是A(x=0)",byId&&L3.byId["n2"].x===0);

// —— Compact 纸面大纲样式（可换行、行高随内容撑开）——
console.log("— compact 密度 —");
{
  const { layoutTree, computeLayout, widthForDepth, heightForText, metricsFor } = await import("./src/lib/layout.ts");
  const c = layoutTree(t, null, "compact");
  const f = layoutTree(t, null, "comfort");
  const base = metricsFor("compact").h;
  assert("紧凑基准行高 34px", base === 34);
  const long = "很长很长很长很长很长很长很长很长很长很长很长很长很长的一段文字";
  const longH = heightForText(long, 208, "compact");
  assert("长文本自动增高（不再截断溢出）", longH > base + 17 && longH >= 3 * 17);
  assert("短文本保持基准行高", heightForText("写一下", 208, "compact") === base);
  assert("显式换行也计入行数", heightForText("第一行\n第二行\n第三行", 208, "compact") > base);
  assert("中文按全角宽度估算", heightForText("中" + "a".repeat(20), 208, "compact") > heightForText("a".repeat(21), 208, "compact") - 1);
  assert("两种密度都不会低于各自基准行高", heightForText("", 208, "compact") === base && heightForText("", 216, "comfort") === metricsFor("comfort").h);
  assert("紧凑模式层级宽度更窄", widthForDepth(0, "compact") < widthForDepth(0, "comfort"));
  // 用全部节点的纵向跨度（前面的折叠用例改过 t，不能只看叶子）
  const cSpan = Math.max(...c.nodes.map((n) => n.y)) - Math.min(...c.nodes.map((n) => n.y));
  const fSpan = Math.max(...f.nodes.map((n) => n.y)) - Math.min(...f.nodes.map((n) => n.y));
  assert("紧凑模式纵向占位更小（一屏能看到更多节点）", cSpan < fSpan);
  assert("切换密度不改变树结构", c.nodes.length === f.nodes.length && c.edges.length === f.edges.length);
  const cn = computeLayout(t, null, "compact");
  assert("computeLayout 把密度传给卡片", cn.nodes.every((n) => n.data.density === "compact"));
  assert("卡片拿到子节点计数（折叠计数 chip 用）", cn.nodes.some((n) => n.data.childCount > 0));
}

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
process.exit(fail>0?1:0);

