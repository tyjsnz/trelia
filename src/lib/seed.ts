// 示例计划树：用“工作室网站”这个题材，展示目标→分支→任务的形状
// 从 store 里抽出来，服务端 boardStore 也要用。
import type { TreeState } from "./tree";
import { createTree, addChild, toggleDone } from "./tree";

export function seedTree(): TreeState {
  let t = createTree("A studio site people love & book in 2 taps");
  const root = t.rootId;

  const b1 = addChild(t, root, "Show the vibe");
  t = b1.state;
  addChild(t, b1.id, "Shoot the studio");
  addChild(t, b1.id, "Describe the 3 classes");
  addChild(t, b1.id, "Why it matters");

  const b2 = addChild(t, root, "Make booking easy");
  t = b2.state;
  addChild(t, b2.id, "Schedule on the homepage");
  addChild(t, b2.id, "Test booking on a phone");

  const b3 = addChild(t, root, "Already works");
  t = b3.state;
  const d1 = addChild(t, b3.id, "Class booking");
  t = toggleDone(d1.state, d1.id);
  const d2 = addChild(t, b3.id, "Pottery orders");
  t = toggleDone(d2.state, d2.id);

  return t;
}
