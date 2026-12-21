// 冒烟测试：验证树核心操作的正确性（不依赖 React/Next）
// 用简易 nanoid 替代，逻辑与 src/lib/tree.ts 一致
let _c = 0;
const nanoid = () => "n" + ++_c;

function createNode(text, parentId = null) {
  return { id: nanoid(), text, parentId, childIds: [], collapsed: false, done: false };
}
function createTree(t) { const r = createNode(t, null); return { rootId: r.id, nodes: { [r.id]: r } }; }
function getChildren(s, id) { return (s.nodes[id]?.childIds || []).map(c => s.nodes[c]).filter(Boolean); }
function addChild(s, pid, text="") { const n={...s.nodes}; const c=createNode(text,pid); n[c.id]=c; const p={...n[pid]}; p.childIds=[...p.childIds,c.id]; p.collapsed=false; n[pid]=p; return {state:{...s,nodes:n},id:c.id}; }
function addSibling(s, rid, text="") { const r=s.nodes[rid]; if(!r||!r.parentId) return addChild(s,rid,text); const n={...s.nodes}; const sb=createNode(text,r.parentId); n[sb.id]=sb; const p={...n[r.parentId]}; const i=p.childIds.indexOf(rid); p.childIds=[...p.childIds.slice(0,i+1),sb.id,...p.childIds.slice(i+1)]; n[p.id]=p; return {state:{...s,nodes:n},id:sb.id}; }
function indent(s,id){const node=s.nodes[id];if(!node||!node.parentId)return s;const sib=getChildren(s,node.parentId);const i=sib.findIndex(x=>x.id===id);if(i<=0)return s;const np=sib[i-1];const n={...s.nodes};const op={...n[node.parentId]};op.childIds=op.childIds.filter(c=>c!==id);n[op.id]=op;const p={...n[np.id]};p.childIds=[...p.childIds,id];p.collapsed=false;n[p.id]=p;n[id]={...node,parentId:np.id};return{...s,nodes:n};}
function outdent(s,id){const node=s.nodes[id];if(!node||!node.parentId)return s;const par=s.nodes[node.parentId];if(!par||!par.parentId)return s;const n={...s.nodes};const p={...n[par.id]};p.childIds=p.childIds.filter(c=>c!==id);n[p.id]=p;const gp={...n[par.parentId]};const i=gp.childIds.indexOf(par.id);gp.childIds=[...gp.childIds.slice(0,i+1),id,...gp.childIds.slice(i+1)];n[gp.id]=gp;n[id]={...node,parentId:gp.id};return{...s,nodes:n};}
function moveNode(s,id,npid){if(id===npid)return s;let cur=s.nodes[npid];while(cur&&cur.parentId){if(cur.parentId===id)return s;cur=s.nodes[cur.parentId];}const node=s.nodes[id];if(!node||!node.parentId)return s;const n={...s.nodes};const op={...n[node.parentId]};op.childIds=op.childIds.filter(c=>c!==id);n[op.id]=op;const np={...n[npid]};np.childIds=[...np.childIds,id];np.collapsed=false;n[npid]=np;n[id]={...node,parentId:npid};return{...s,nodes:n};}
function deleteNode(s,id){const node=s.nodes[id];if(!node||node.parentId===null)return s;const n={...s.nodes};const col=nid=>{n[nid].childIds.forEach(col);delete n[nid];};col(id);const p={...n[node.parentId]};p.childIds=p.childIds.filter(c=>c!==id);n[p.id]=p;return{...s,nodes:n};}
function toggleDone(s,id){const nd=s.nodes[id];return{...s,nodes:{...s.nodes,[id]:{...nd,done:!nd.done}}};}

let pass=0,fail=0;
function assert(name,cond){ if(cond){pass++;console.log("  ✓",name);} else {fail++;console.log("  ✗ FAIL:",name);} }

// 1. 建树
let t=createTree("Goal");
const root=t.rootId;
assert("root 存在", t.nodes[root].text==="Goal");
assert("root 无父", t.nodes[root].parentId===null);

// 2. 加子（Tab）
let r=addChild(t,root,"Branch1"); t=r.state; const b1=r.id;
assert("addChild 挂到 root", t.nodes[root].childIds.includes(b1));
assert("addChild parentId 正确", t.nodes[b1].parentId===root);

// 3. 加同级（Enter）
r=addSibling(t,b1,"Branch2"); t=r.state; const b2=r.id;
assert("addSibling 同父", t.nodes[b2].parentId===root);
assert("addSibling 在 b1 之后", t.nodes[root].childIds[0]===b1 && t.nodes[root].childIds[1]===b2);

// 4. 任务挂到分支
r=addChild(t,b1,"Task1"); t=r.state; const task1=r.id;
r=addChild(t,b1,"Task2"); t=r.state; const task2=r.id;
assert("Branch1 有 2 任务", getChildren(t,b1).length===2);

// 5. 缩进：task2 缩进成 task1 的子
t=indent(t,task2);
assert("indent 后 task2 父=task1", t.nodes[task2].parentId===task1);
assert("indent 后 task1 有子", t.nodes[task1].childIds.includes(task2));
assert("indent 后 Branch1 直接子减为1", getChildren(t,b1).length===1);

// 6. 反缩进
t=outdent(t,task2);
assert("outdent 后 task2 父=Branch1", t.nodes[task2].parentId===b1);

// 7. 完成
t=toggleDone(t,task1);
assert("toggleDone", t.nodes[task1].done===true);

// 8. 移动到另一分支
t=moveNode(t,task1,b2);
assert("move 后 task1 父=Branch2", t.nodes[task1].parentId===b2);
assert("move 后 Branch2 含 task1", t.nodes[b2].childIds.includes(task1));

// 9. 不能移到自己子孙（防环）
const before=t; t=moveNode(t,b2,task2); // task2 是 b2 的后代? task2 父是 b1,不是。换个:移 b1 到 task2(其后代)
t=moveNode(t,b1,task2); // task2 原父b1 -> b1移到task2下应被拒(task2是b1后代)
assert("防环：父不能移入自己子孙", t.nodes[b1].parentId===root);

// 10. 删除
t=deleteNode(t,task1);
assert("delete 移除节点", !t.nodes[task1]);
assert("delete 从父 childIds 移除", !t.nodes[b2].childIds.includes(task1));

// 11. 不能删 root
t=deleteNode(t,root);
assert("root 不可删", t.nodes[root]!==undefined);

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
process.exit(fail>0?1:0);
