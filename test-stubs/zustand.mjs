// 仅用于沙盒冒烟测试：沙盒里的 zustand 安装不完整（缺 vanilla 与 package.json）。
// 实现 create 的最小语义，足以驱动 useFlameStore 的 getState/set 逻辑。
export function create(initializer) {
  const listeners = new Set();
  let state;
  const set = (partial, replace) => {
    const next = typeof partial === "function" ? partial(state) : partial;
    state = replace ? next : { ...state, ...next };
    listeners.forEach((fn) => fn(state));
  };
  const get = () => state;
  state = initializer(set, get);
  const hook = (selector) => (selector ? selector(state) : state);
  hook.getState = get;
  hook.setState = set;
  hook.subscribe = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  };
  return hook;
}
