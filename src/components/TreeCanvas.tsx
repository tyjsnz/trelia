"use client";

import { useCallback, useEffect, useRef } from "react";
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  useReactFlow,
  ReactFlowProvider,
  type Node,
  type Edge,
  type Connection,
} from "reactflow";
import "reactflow/dist/style.css";
import { useTreeStore } from "@/store/useTreeStore";
import { TreeNodeCard } from "./TreeNodeCard";
import { computeLayout } from "@/lib/layout";
import { getChildren } from "@/lib/tree";

const nodeTypes = { card: TreeNodeCard };

function Canvas() {
  const tree = useTreeStore((s) => s.tree);
  const focusId = useTreeStore((s) => s.focusId);
  const select = useTreeStore((s) => s.select);
  const startEditing = useTreeStore((s) => s.startEditing);
  const move = useTreeStore((s) => s.move);
  const density = useTreeStore((s) => s.density);
  const { fitView, setCenter } = useReactFlow();

  const { nodes, edges } = computeLayout(tree, focusId, density);
  const nodeCount = nodes.length;
  const prevCount = useRef<number | null>(null);

  // 首次挂载：整体收进视野，留白多一点
  useEffect(() => {
    const t = setTimeout(() => fitView({ padding: 0.22, duration: 400, maxZoom: 1 }), 60);
    return () => clearTimeout(t);
  }, [fitView]);

  // 节点数量变化（新增/删除/折叠/粘贴导入）时重新收进视野，
  // 避免新节点长在视口外“看不到”。文字编辑不改变数量，不会打断输入。
  useEffect(() => {
    if (prevCount.current !== null && prevCount.current !== nodeCount) {
      const t = setTimeout(() => fitView({ padding: 0.22, duration: 350, maxZoom: 1 }), 80);
      prevCount.current = nodeCount;
      return () => clearTimeout(t);
    }
    prevCount.current = nodeCount;
  }, [nodeCount, fitView]);

  // 切换地图样式时重新收进视野（行高变了，视口比例要重算）
  useEffect(() => {
    const t = setTimeout(() => fitView({ padding: 0.22, duration: 350, maxZoom: 1 }), 60);
    return () => clearTimeout(t);
  }, [density, fitView]);

  // 切换聚焦时，把聚焦节点推到视口左侧中部
  useEffect(() => {
    if (!focusId) return;
    const n = nodes.find((x) => x.id === focusId);
    if (n) setCenter(n.position.x + 140, n.position.y + 30, { zoom: 1, duration: 400 });
  }, [focusId, nodes, setCenter]);

  const onNodeClick = useCallback(
    (_: unknown, node: Node) => select(node.id),
    [select]
  );

  const onNodeDoubleClick = useCallback(
    (_: unknown, node: Node) => startEditing(node.id),
    [startEditing]
  );

  const onConnect = useCallback(
    (c: Connection) => {
      if (c.source && c.target) move(c.target, c.source);
    },
    [move]
  );

  const isValidConnection = useCallback(
    (c: Connection | Edge) => {
      const target = "target" in c ? c.target : null;
      const source = "source" in c ? c.source : null;
      if (!target || !source || target === source) return false;
      const desc = getChildren(tree, source).map((n) => n.id);
      return !desc.includes(target);
    },
    [tree]
  );

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodeClick={onNodeClick}
      onNodeDoubleClick={onNodeDoubleClick}
      onConnect={onConnect}
      isValidConnection={isValidConnection}
      onPaneClick={() => {
        select(null);
        startEditing(null);
      }}
      fitView
      fitViewOptions={{ padding: 0.22, maxZoom: 1 }}
      minZoom={0.15}
      maxZoom={1.75}
      nodesDraggable
      nodesConnectable
      elementsSelectable
      selectNodesOnDrag={false}
      // 左键空白处可直接拖动画布（原来只允许中/右键，长计划会够不到）
      panOnDrag
      // 交给我们自己的全局快捷键，否则 React Flow 会吞掉 Backspace/Delete
      deleteKeyCode={null}
      selectionKeyCode={null}
      multiSelectionKeyCode={null}
      zoomOnDoubleClick={false}
      proOptions={{ hideAttribution: true }}
      className="bg-canvas"
    >
      <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="#deded7" />
      <Controls showInteractive={false} position="bottom-right" />
      <MiniMap
        position="bottom-left"
        pannable
        zoomable
        nodeColor="#d7d7cf"
        nodeStrokeColor="#c2c2ba"
        maskColor="rgba(244,244,241,0.72)"
        style={{ width: 130, height: 84, border: "1px solid #e3e3dd", borderRadius: 6 }}
      />
    </ReactFlow>
  );
}

export function TreeCanvas() {
  return (
    <ReactFlowProvider>
      <Canvas />
    </ReactFlowProvider>
  );
}
