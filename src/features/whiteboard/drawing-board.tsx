
'use client';

import { Palette } from "lucide-react";
import React, { useState, useRef, useEffect, useCallback, MouseEvent } from 'react';
import {
  MousePointer2,
  Move,
  Pencil,
  Eraser,
  Square,
  Circle,
  Triangle,
  StickyNote,
  Type,
  ArrowRight,
  Spline,
  Trash2,
  Group as GroupIcon,
  Ungroup,
  Layers,
  Undo,
  Redo,
  PenLine,
  Save,
  Plus,
  X,
  ZoomIn,
  Maximize,
  ZoomOut,
  ArrowLeft,
  ChevronsRightLeft,
  Grid,
  Dot,
  Download,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Slider } from '@/components/ui/slider';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { stageUpload } from '@/features/file-uploads/client';
import jsPDF from 'jspdf';


type Tool =
  | 'select'
  | 'pan'
  | 'draw'
  | 'eraser'
  | 'rect'
  | 'circle'
  | 'triangle'
  | 'note'
  | 'text'
  | 'arrow'
  | 'connector';

type ConnectorStyle = {
  lineStyle?: 'solid' | 'dashed' | 'dotted';
  startArrow?: boolean;
  endArrow?: boolean;
};

type CanvasObject = {
  id: number;
  type: 'icon';
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  stroke: string;
  label?: string;
  icon?: string;
  strokeWidth?: number;
  connectorStyle?: ConnectorStyle;
  rotation?: number;
  children?: CanvasObject[]; // For groups
};

type CanvasPath = {
  id: number;
  type: 'path';
  points: { x: number; y: number }[];
  color: string;
  strokeWidth: number;
};

type WhiteboardObject = CanvasObject | CanvasPath;
  
type WhiteboardTab = {
  id: string;
  name: string;
  objects: WhiteboardObject[];
  history: WhiteboardObject[][];
  historyIndex: number;
  isSaved: boolean;
};

const libraryItems = {
  Compute: [
    { name: 'Server', icon: 'server' },
    { name: 'Lambda', icon: 'lambda' },
    { name: 'K8s', icon: 'k8s' },
    { name: 'Container', icon: 'container' }
  ],
  Database: [
    { name: 'Database', icon: 'database' },
    { name: 'Bucket', icon: 'bucket' },
    { name: 'RDS', icon: 'rds' },
    { name: 'NoSQL', icon: 'nosql' }
  ],
  Network: [
    { name: 'Cloud', icon: 'cloud' },
    { name: 'VPC', icon: 'vpc' },
    { name: 'Load Balancer', icon: 'lb' },
    { name: 'Internet', icon: 'internet' }
  ],
  Security: [
    { name: 'Lock', icon: 'lock' },
    { name: 'WAF', icon: 'waf' }
  ],
  Messaging: [
    { name: 'Queue', icon: 'queue' },
    { name: 'Topic', icon: 'topic' }
  ],
   General: [
    { name: 'User', icon: 'user' },
    { name: 'Mobile', icon: 'mobile' },
    { name: 'Web', icon: 'web' }
  ],
};

const shapeTools = [
  { tool: 'rect' as Tool, title: 'Rectangle', icon: <Square /> },
  { tool: 'circle' as Tool, title: 'Circle', icon: <Circle /> },
  { tool: 'triangle' as Tool, title: 'Triangle', icon: <Triangle /> },
  { tool: 'note' as Tool, title: 'Sticky Note', icon: <StickyNote /> },
  { tool: 'text' as Tool, title: 'Text (T)', icon: <Type /> },
  { tool: 'arrow' as Tool, title: 'Arrow', icon: <ArrowRight /> },
  { tool: 'connector' as Tool, title: 'Curved Connector', icon: <Spline /> },
];

type ResizeHandle = 'tl' | 'tr' | 'bl' | 'br' | 't' | 'b' | 'l' | 'r';
type BackgroundStyle = 'none' | 'dots' | 'grid';


const drawArrowhead = (ctx: CanvasRenderingContext2D, from: {x:number, y:number}, to: {x:number, y:number}, radius: number) => {
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    
    ctx.save();
    ctx.beginPath();
    ctx.translate(to.x, to.y);
    ctx.rotate(angle);
    ctx.moveTo(0, 0);
    ctx.lineTo(-radius, -radius / 2);
    ctx.lineTo(-radius, radius / 2);
    ctx.closePath();
    ctx.restore();
    ctx.fill();
};

const drawIcon = (ctx: CanvasRenderingContext2D, icon: string, x: number, y: number, w: number, h: number, color: string, stroke: string, label?: string, strokeWidth: number = 2, connectorStyle: ConnectorStyle = {}, children?: CanvasObject[]) => {
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.fillStyle = color;
    ctx.lineWidth = strokeWidth;
    
    if (connectorStyle.lineStyle === 'dashed') {
        ctx.setLineDash([8, 8]);
    } else if (connectorStyle.lineStyle === 'dotted') {
        ctx.setLineDash([strokeWidth, strokeWidth * 2]);
    }

    ctx.font = `bold 12px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    switch(icon) {
        case 'group':
            ctx.strokeStyle = 'transparent';
            ctx.fillStyle = 'transparent';
            
            if (children) {
                children.forEach(child => {
                    drawIcon(ctx, child.icon || 'rect', x + child.x, y + child.y, child.width, child.height, child.color, child.stroke, child.label, child.strokeWidth, child.connectorStyle, child.children);
                });
            }
            break;
        case 'rect':
        case 'note':
        case 'server':
        case 'container':
        case 'vpc':
        case 'lb':
        case 'waf':
        case 'queue':
        case 'topic':
        case 'mobile':
        case 'web':
        case 'lock':
            ctx.beginPath();
            ctx.rect(x, y, w, h);
            ctx.fill();
            ctx.stroke();
            break;
        case 'database':
        case 'rds':
        case 'nosql':
            const topEllipseY = y + h * 0.2;
            const bottomEllipseY = y + h * 0.8;
            const ellipseH = h * 0.4;
            
            // Draw top ellipse
            ctx.beginPath();
            ctx.ellipse(x + w / 2, topEllipseY, w / 2, ellipseH / 2, 0, 0, 2 * Math.PI);
            ctx.fill();
            ctx.stroke();
            
            // Draw cylinder body
            ctx.beginPath();
            ctx.moveTo(x, topEllipseY);
            ctx.lineTo(x, bottomEllipseY);
            ctx.ellipse(x + w / 2, bottomEllipseY, w / 2, ellipseH / 2, 0, Math.PI, 2 * Math.PI);
            ctx.lineTo(x + w, topEllipseY);
            ctx.stroke();
            
            // Re-draw top ellipse stroke to be on top
            ctx.beginPath();
            ctx.ellipse(x + w / 2, topEllipseY, w / 2, ellipseH / 2, 0, 0, 2 * Math.PI);
            ctx.stroke();
            break;
        case 'bucket':
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + w, y);
            ctx.lineTo(x + w - 10, y + h);
            ctx.lineTo(x + 10, y + h);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            break;
        case 'lambda':
            ctx.beginPath();
            ctx.rect(x,y,w,h);
            ctx.stroke();
            ctx.fillStyle = stroke;
            ctx.fillText('λ', x + w / 2, y + h / 2);
            break;
        case 'k8s':
             const cx = x + w / 2;
             const cy = y + h / 2;
             const radius = Math.min(w, h) / 2;
             ctx.beginPath();
             ctx.moveTo(cx + radius, cy);
             for (let i = 1; i < 7; i++) {
                 ctx.lineTo(cx + radius * Math.cos(i * 2 * Math.PI / 7), cy + radius * Math.sin(i * 2 * Math.PI / 7));
             }
             ctx.closePath();
             ctx.stroke();
            break;
        case 'cloud':
        case 'internet':
            ctx.beginPath();
            ctx.moveTo(x + w * 0.2, y + h * 0.6);
            ctx.bezierCurveTo(x, y + h, x + w * 0.4, y + h * 1.2, x + w * 0.6, y + h * 0.9);
            ctx.bezierCurveTo(x + w * 0.7, y + h * 1.1, x + w, y + h, x + w * 0.9, y + h * 0.7);
            ctx.bezierCurveTo(x + w * 1.1, y + h * 0.4, x + w * 0.8, y + h * 0.2, x + w * 0.6, y + h * 0.4);
            ctx.bezierCurveTo(x + w * 0.5, y + h * 0.1, x + w * 0.2, y + h * 0.2, x + w * 0.2, y + h * 0.6);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            break;
        case 'user':
            ctx.beginPath();
            ctx.arc(x + w/2, y + h/3, Math.min(w,h)/4, 0, 2*Math.PI);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(x+w/2, y+h, w/2, Math.PI, 2*Math.PI);
            ctx.fill();
            ctx.stroke();
            break;
        case 'circle':
             ctx.beginPath();
             ctx.arc(x + w / 2, y + h / 2, Math.min(w,h) / 2, 0, 2 * Math.PI);
             ctx.fill();
             ctx.stroke();
             break;
        case 'triangle':
             ctx.beginPath();
             ctx.moveTo(x + w / 2, y);
             ctx.lineTo(x + w, y + h);
             ctx.lineTo(x, y + h);
             ctx.closePath();
             ctx.fill();
             ctx.stroke();
             break;
        case 'arrow':
            const midY = y + h / 2;
            ctx.beginPath();
            ctx.moveTo(x, midY);
            ctx.lineTo(x + w, midY);
            ctx.stroke();
            ctx.fillStyle = ctx.strokeStyle;
            if (connectorStyle.startArrow) drawArrowhead(ctx, {x: x+w, y: midY}, {x, y: midY}, 10);
            if (connectorStyle.endArrow) drawArrowhead(ctx, {x, y: midY}, {x: x+w, y: midY}, 10);
            break;
        case 'connector':
             ctx.beginPath();
             ctx.moveTo(x, y + h);
             ctx.bezierCurveTo(x + w / 2, y + h, x + w / 2, y, x + w, y);
             ctx.stroke();
             ctx.fillStyle = ctx.strokeStyle;
             if (connectorStyle.startArrow) drawArrowhead(ctx, {x: x+w, y:y}, {x:x,y:y+h}, 10);
             if (connectorStyle.endArrow) drawArrowhead(ctx, {x:x, y:y+h}, {x:x+w, y:y}, 10);
             break;
        case 'text':
             ctx.fillStyle = stroke;
             if (label) ctx.fillText(label, x + w/2, y+h/2, w - 10);
             break;
        default:
            ctx.beginPath();
            ctx.rect(x,y,w,h);
            ctx.fill();
            ctx.stroke();
            break;
    }

    if (label && icon !== 'text' && icon !== 'lambda') {
        ctx.fillStyle = stroke;
        ctx.fillText(label, x + w / 2, y + h / 2, w - 10);
    }
    
    ctx.restore();
}

export default function WhiteboardPage() {
  const { toast } = useToast();
  const [tabs, setTabs] = useState<WhiteboardTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string>('');
  const [activeTool, setActiveTool] = useState<Tool>('select');
  const [fillColor, setFillColor] = useState('#ffffff');
  const [strokeColor, setStrokeColor] = useState('#1e293b');
  const [strokeWidth, setStrokeWidth] = useState(2);
  const [backgroundStyle, setBackgroundStyle] = useState<BackgroundStyle>('grid');

  
  const [isDrawing, setIsDrawing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState<ResizeHandle | null>(null);
  const [selectedObjects, setSelectedObjects] = useState<WhiteboardObject[]>([]);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isMarqueeSelecting, setIsMarqueeSelecting] = useState(false);
  const [marqueeStart, setMarqueeStart] = useState({ x: 0, y: 0 });
  const [marqueeEnd, setMarqueeEnd] = useState({ x: 0, y: 0 });

  const [isRenameSheetOpen, setRenameSheetOpen] = useState(false);
  const [renameInput, setRenameInput] = useState('');


  const savedVersion = useRef(-1);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeTab = tabs.find(tab => tab.id === activeTabId);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/study?page=whiteboard').then(r => {if (!r.ok) throw new Error('Could not load whiteboard'); return r.json()}).then(data => {
      if(cancelled)return;
      const saved = data.materials.find((m: {id:string}) => m.id === 'tool-state-whiteboard');
      if(saved) {const state=JSON.parse(saved.content);savedVersion.current=saved.version;setTabs(state.tabs);setActiveTabId(state.activeTabId);}
      else {const defaultTabId=`tab-${Date.now()}`;setTabs([{id:defaultTabId,name:'Untitled',objects:[],history:[[]],historyIndex:0,isSaved:true}]);setActiveTabId(defaultTabId);}
    }).catch(error=>toast({title:'Could not load whiteboard',description:String(error),variant:'destructive'}));
    return () => {cancelled=true};
  }, []);
  
  const updateCurrentTabObjects = (newObjects: WhiteboardObject[], saveToHistory: boolean = true) => {
    if (!activeTab) return;
    if (saveToHistory) {
        const newHistory = activeTab.history.slice(Math.max(0, activeTab.historyIndex - 48), activeTab.historyIndex + 1);
        newHistory.push(newObjects);
        setTabs(tabs.map(tab => tab.id === activeTabId ? { ...tab, objects: newObjects, history: newHistory, historyIndex: newHistory.length - 1, isSaved: false } : tab));
    } else {
        setTabs(tabs.map(tab => tab.id === activeTabId ? { ...tab, objects: newObjects, isSaved: false } : tab));
    }
  };

  const updateCurrentTab = (updates: Partial<WhiteboardTab>) => {
    setTabs(tabs.map(tab => tab.id === activeTabId ? { ...tab, ...updates } : tab));
  };
  
  const handleUndo = () => {
      if (!activeTab || activeTab.historyIndex <= 0) return;
      const newIndex = activeTab.historyIndex - 1;
      updateCurrentTab({ objects: activeTab.history[newIndex], historyIndex: newIndex });
  }

  const handleRedo = () => {
      if (!activeTab || activeTab.historyIndex >= activeTab.history.length - 1) return;
      const newIndex = activeTab.historyIndex + 1;
      updateCurrentTab({ objects: activeTab.history[newIndex], historyIndex: newIndex });
  }

  const getCanvasPoint = (screenX: number, screenY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: (screenX - rect.left - offset.x) / scale,
      y: (screenY - rect.top - offset.y) / scale,
    };
  };
  
  const drawBackground = useCallback((ctx: CanvasRenderingContext2D) => {
      if (!canvasRef.current) return;
      const canvas = canvasRef.current;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (backgroundStyle === 'none') {
          return;
      }
      
      const gridSize = 20;
      const scaledGridSize = gridSize * scale;

      if (backgroundStyle === 'dots') {
          ctx.fillStyle = '#e2e8f0';
          for (let x = (offset.x % scaledGridSize); x < canvas.width; x += scaledGridSize) {
              for (let y = (offset.y % scaledGridSize); y < canvas.height; y += scaledGridSize) {
                  ctx.beginPath();
                  ctx.arc(x, y, 1, 0, 2 * Math.PI);
                  ctx.fill();
              }
          }
      } else if (backgroundStyle === 'grid') {
          ctx.beginPath();
          ctx.fillStyle = '#f1f5f9';
          for (let x = (offset.x % (scaledGridSize * 2)); x < canvas.width; x += scaledGridSize * 2) {
            for (let y = (offset.y % (scaledGridSize * 2)); y < canvas.height; y += scaledGridSize * 2) {
              ctx.fillRect(x, y, scaledGridSize, scaledGridSize);
              ctx.fillRect(x + scaledGridSize, y + scaledGridSize, scaledGridSize, scaledGridSize);
            }
          }
      }
  }, [backgroundStyle, scale, offset]);


  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    drawBackground(ctx);

    ctx.translate(offset.x, offset.y);
    ctx.scale(scale, scale);


    activeTab?.objects.forEach(obj => {
        if (obj.type === 'icon') {
            drawIcon(ctx, obj.icon || 'rect', obj.x, obj.y, obj.width, obj.height, obj.color, obj.stroke, obj.label, obj.strokeWidth, obj.connectorStyle, obj.children);
        } else if (obj.type === 'path') {
            ctx.strokeStyle = obj.color;
            ctx.lineWidth = obj.strokeWidth;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            if (obj.points.length > 0) {
              ctx.moveTo(obj.points[0].x, obj.points[0].y);
              for (let i = 1; i < obj.points.length; i++) {
                ctx.lineTo(obj.points[i].x, obj.points[i].y);
              }
              ctx.stroke();
            }
        }
    });

    if (isMarqueeSelecting) {
      ctx.fillStyle = 'rgba(59, 130, 246, 0.1)';
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.8)';
      ctx.lineWidth = 1 / scale;
      ctx.strokeRect(
        marqueeStart.x,
        marqueeStart.y,
        marqueeEnd.x - marqueeStart.x,
        marqueeEnd.y - marqueeStart.y
      );
       ctx.fillRect(
        marqueeStart.x,
        marqueeStart.y,
        marqueeEnd.x - marqueeStart.x,
        marqueeEnd.y - marqueeStart.y
      );
    }

    if (selectedObjects.length > 0 && !isMarqueeSelecting) {
        ctx.strokeStyle = 'rgba(59, 130, 246, 0.8)';
        ctx.lineWidth = 2 / scale;
        ctx.setLineDash([6 / scale, 3 / scale]);
        
        selectedObjects.forEach(obj => {
            if (obj.type === 'icon') {
                 if (obj.icon === 'group' && obj.children) {
                    ctx.strokeRect(obj.x - 4 / scale, obj.y - 4 / scale, obj.width + 8 / scale, obj.height + 8 / scale);
                } else {
                    ctx.strokeRect(obj.x - 4 / scale, obj.y - 4 / scale, obj.width + 8 / scale, obj.height + 8 / scale);
                }
            }
        });

        if (selectedObjects.length === 1 && selectedObjects[0].type === 'icon') {
            const obj = selectedObjects[0];
            const handleSize = 8 / scale;
            const handles = {
              tl: { x: obj.x - handleSize/2, y: obj.y - handleSize/2 },
              tr: { x: obj.x + obj.width - handleSize/2, y: obj.y - handleSize/2 },
              bl: { x: obj.x - handleSize/2, y: obj.y + obj.height - handleSize/2 },
              br: { x: obj.x + obj.width - handleSize/2, y: obj.y + obj.height - handleSize/2 },
            };
            ctx.fillStyle = 'rgba(59, 130, 246, 1)';
            Object.values(handles).forEach(h => ctx.fillRect(h.x, h.y, handleSize, handleSize));
        }

        ctx.setLineDash([]);
    }
    ctx.restore();
  }, [activeTab, selectedObjects, scale, offset, drawBackground, isMarqueeSelecting, marqueeStart, marqueeEnd]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !containerRef.current) return;
    const dpr = 1; 
    const rect = containerRef.current.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d');
    ctx?.scale(dpr, dpr);
    draw();
  }, [draw, activeTab]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
        const resizeObserver = new ResizeObserver(() => draw());
        resizeObserver.observe(canvas);
        return () => resizeObserver.disconnect();
    }
  }, [draw]);
  
  useEffect(() => {
    if (selectedObjects.length === 1 && selectedObjects[0].type === 'icon') {
      const obj = selectedObjects[0];
      const needsUpdate =
        obj.color !== fillColor ||
        obj.stroke !== strokeColor ||
        obj.strokeWidth !== strokeWidth;

      if (needsUpdate && activeTab) {
          const updatedObjects = activeTab.objects.map(o =>
              o.id === obj.id ? { ...o, color: fillColor, stroke: strokeColor, strokeWidth } : o
          );
          updateCurrentTabObjects(updatedObjects, false);
          setSelectedObjects([{ ...obj, color: fillColor, stroke: strokeColor, strokeWidth }]);
      }
    }
  }, [fillColor, strokeColor, strokeWidth]);

  const getObjectAtPosition = (x: number, y: number): WhiteboardObject | null => {
      if (!activeTab) return null;
      for (let i = activeTab.objects.length - 1; i >= 0; i--) {
          const obj = activeTab.objects[i];
          if (obj.type === 'icon') {
               if (x >= obj.x && x <= obj.x + obj.width && y >= obj.y && y <= obj.y + obj.height) {
                    return obj;
               }
          }
      }
      return null;
  }
  
  const getResizeHandleAtPosition = (x: number, y: number, obj: CanvasObject): ResizeHandle | null => {
    const handleSize = 10 / scale;
    const handles = {
      tl: { x: obj.x, y: obj.y },
      tr: { x: obj.x + obj.width, y: obj.y },
      bl: { x: obj.x, y: obj.y + obj.height },
      br: { x: obj.x + obj.width, y: obj.y + obj.height },
    };
    for (const [key, pos] of Object.entries(handles)) {
        if (Math.hypot(x - pos.x, y - pos.y) < handleSize) {
            return key as ResizeHandle;
        }
    }
    return null;
  }
  
  const eraseAtPosition = (x: number, y: number) => {
    if (!activeTab) return;
    const eraserSize = 20 / scale; 
    let changed = false;

    const updatedObjects = activeTab.objects.map(obj => {
        if (obj.type === 'path') {
            const originalLength = obj.points.length;
            const newPoints = obj.points.filter(p => Math.hypot(p.x - x, p.y - y) > eraserSize / 2);
            if (newPoints.length < originalLength) {
                changed = true;
                return newPoints.length > 1 ? { ...obj, points: newPoints } : null;
            }
        } else if (obj.type === 'icon') {
            const isHit = x > obj.x && x < obj.x + obj.width && y > obj.y && y < obj.y + obj.height;
            if (isHit) {
                changed = true;
                return null;
            }
        }
        return obj;
    }).filter(Boolean) as WhiteboardObject[];

    if (changed) {
      updateCurrentTabObjects(updatedObjects, false);
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pos = getCanvasPoint(e.clientX, e.clientY);
    if (!activeTab) return;

    if (activeTool === 'pan' || (e.button === 1) || e.altKey) {
      setIsPanning(true);
      setPanStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
      canvasRef.current!.style.cursor = 'grabbing';
      return;
    }

    if (activeTool === 'select') {
        let handle: ResizeHandle | null = null;
        if (selectedObjects.length === 1 && selectedObjects[0].type === 'icon') {
            handle = getResizeHandleAtPosition(pos.x, pos.y, selectedObjects[0]);
        }

        if (handle) {
            setIsResizing(handle);
            setDragOffset(pos);
        } else {
            const clickedObject = getObjectAtPosition(pos.x, pos.y);
            
            if (e.shiftKey) {
                if (clickedObject) {
                    const isSelected = selectedObjects.some(o => o.id === clickedObject.id);
                    if (isSelected) {
                        setSelectedObjects(selectedObjects.filter(o => o.id !== clickedObject.id));
                    } else {
                        setSelectedObjects([...selectedObjects, clickedObject]);
                    }
                }
            } else {
                 if (clickedObject) {
                    if (!selectedObjects.some(o => o.id === clickedObject.id)) {
                        setSelectedObjects([clickedObject]);
                    }
                    setIsDragging(true);
                    setDragOffset({ x: pos.x - (clickedObject.type === 'icon' ? clickedObject.x : 0), y: pos.y - (clickedObject.type === 'icon' ? clickedObject.y : 0) });


                    if (clickedObject.type === 'icon') {
                        setFillColor(clickedObject.color);
                        setStrokeColor(clickedObject.stroke);
                        setStrokeWidth(clickedObject.strokeWidth || 2);
                    }
                 } else {
                    setSelectedObjects([]);
                    setIsMarqueeSelecting(true);
                    setMarqueeStart(pos);
                    setMarqueeEnd(pos);
                 }
            }
        }
    } else if (activeTool === 'draw') {
        setIsDrawing(true);
        const newPath: CanvasPath = {
          id: Date.now(),
          type: 'path',
          points: [pos],
          color: strokeColor,
          strokeWidth: strokeWidth,
        };
        updateCurrentTabObjects([...activeTab.objects, newPath], false);

    } else if (activeTool === 'eraser') {
      setIsDrawing(true);
      eraseAtPosition(pos.x, pos.y);
    } else if (shapeTools.some(st => st.tool === activeTool)) {
        addShapeToCanvas(activeTool, pos);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pos = getCanvasPoint(e.clientX, e.clientY);
    if (!activeTab) return;
    
    if (isPanning) {
      setOffset({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
      return;
    }
    
    if (activeTool === 'select') {
        if (isDragging && selectedObjects.length > 0) {
             const newX = pos.x - dragOffset.x;
             const newY = pos.y - dragOffset.y;
             
             const firstObject = selectedObjects[0];
             const dx = newX - (firstObject as CanvasObject).x;
             const dy = newY - (firstObject as CanvasObject).y;


            const selectedIds = new Set(selectedObjects.map(o => o.id));

            const updatedObjects = activeTab.objects.map(obj => {
                if (selectedIds.has(obj.id)) {
                    if(obj.type === 'icon') {
                        return { ...obj, x: obj.x + dx, y: obj.y + dy };
                    }
                    if(obj.type === 'path') {
                        return { ...obj, points: obj.points.map(p => ({ x: p.x + dx, y: p.y + dy })) };
                    }
                }
                return obj;
            });
            const updatedSelected = selectedObjects.map(obj => {
                if (obj.type === 'icon') {
                    return { ...obj, x: obj.x + dx, y: obj.y + dy };
                }
                 if (obj.type === 'path') {
                    return { ...obj, points: obj.points.map(p => ({ x: p.x + dx, y: p.y + dy })) };
                }
                return obj;
            });
            
            setSelectedObjects(updatedSelected);
            updateCurrentTabObjects(updatedObjects as WhiteboardObject[], false);
        } else if (isResizing && selectedObjects.length === 1 && selectedObjects[0].type === 'icon') {
            const obj = selectedObjects[0];
            const { x: startX, y: startY } = dragOffset;
            const dx = pos.x - startX;
            const dy = pos.y - startY;

            let { x, y, width, height } = obj;

            if (isResizing.includes('l')) { x += dx; width -= dx; }
            if (isResizing.includes('r')) { width += dx; }
            if (isResizing.includes('t')) { y += dy; height -= dy; }
            if (isResizing.includes('b')) { height += dy; }
            
            if (width < 10) { width = 10; x = obj.x; }
            if (height < 10) { height = 10; y = obj.y; }

            const updated = { ...obj, x, y, width, height };
            const updatedObjects = activeTab.objects.map(o => o.id === obj.id ? updated : o);
            setSelectedObjects([updated]);
            updateCurrentTabObjects(updatedObjects as WhiteboardObject[], false);
            setDragOffset(pos);
        } else if (isMarqueeSelecting) {
            setMarqueeEnd(pos);
        }
    } else if (activeTool === 'draw' && isDrawing) {
        const currentObjects = activeTab.objects;
        const currentPath = currentObjects[currentObjects.length - 1];

        if (currentPath && currentPath.type === 'path') {
            const updatedPath = { ...currentPath, points: [...currentPath.points, pos] };
            updateCurrentTabObjects([...currentObjects.slice(0, -1), updatedPath], false);
        }
    } else if (activeTool === 'eraser' && isDrawing) {
      eraseAtPosition(pos.x, pos.y);
    }
  };

  const handleMouseUp = (e: MouseEvent) => {
    if (isPanning) {
      canvasRef.current!.style.cursor = 'grab';
    }
    if (isMarqueeSelecting) {
      const startX = Math.min(marqueeStart.x, marqueeEnd.x);
      const startY = Math.min(marqueeStart.y, marqueeEnd.y);
      const endX = Math.max(marqueeStart.x, marqueeEnd.x);
      const endY = Math.max(marqueeStart.y, marqueeEnd.y);

      const objectsInMarquee = activeTab?.objects.filter(obj => {
        if (obj.type === 'icon') {
          return obj.x > startX && (obj.x + obj.width) < endX && obj.y > startY && (obj.y + obj.height) < endY;
        }
         if (obj.type === 'path') {
          return obj.points.every(p => p.x > startX && p.x < endX && p.y > startY && p.y < endY);
        }
        return false;
      }) || [];

      setSelectedObjects(objectsInMarquee);
      setIsMarqueeSelecting(false);
    } else if (isDrawing || isDragging || isResizing) {
        if(activeTab?.objects) updateCurrentTabObjects(activeTab.objects, true);
    }
    
    setIsDrawing(false);
    setIsDragging(false);
    setIsResizing(null);
    setIsPanning(false);
  };
  
  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
     if (e.ctrlKey || e.metaKey) {
        const delta = e.deltaY > 0 ? 0.9 : 1.1;
        const newScale = Math.max(0.1, Math.min(scale * delta, 5));
        
        const rect = canvasRef.current!.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const newOffsetX = mouseX - (mouseX - offset.x) * (newScale / scale);
        const newOffsetY = mouseY - (mouseY - offset.y) * (newScale / scale);

        setScale(newScale);
        setOffset({ x: newOffsetX, y: newOffsetY });
     } else {
        setOffset(prev => ({x: prev.x - e.deltaX, y: prev.y - e.deltaY}));
     }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pos = getCanvasPoint(e.clientX, e.clientY);
    const clickedObject = getObjectAtPosition(pos.x, pos.y);

    if (clickedObject && clickedObject.type === 'icon' && (clickedObject.icon === 'text' || clickedObject.icon === 'note')) {
        const newText = window.prompt("Enter text:", clickedObject.label);
        if (newText !== null && activeTab) {
            const updatedObjects = activeTab.objects.map(obj => 
                obj.id === clickedObject.id ? { ...obj, label: newText } : obj
            );
            updateCurrentTabObjects(updatedObjects as WhiteboardObject[]);
        }
    }
  }

  const addObjectToCanvas = (item: {name: string, icon: string}) => {
      if (!activeTab || !canvasRef.current) return;
      const { x, y } = getCanvasPoint(canvasRef.current.width / 2, canvasRef.current.height / 2);

      const newObject: CanvasObject = {
          id: Date.now(),
          type: 'icon',
          x,
          y,
          width: 80,
          height: 60,
          color: fillColor,
          stroke: strokeColor,
          label: item.name,
          icon: item.icon,
          strokeWidth: strokeWidth,
      };

      updateCurrentTabObjects([...activeTab.objects, newObject]);
  };
    
  const addShapeToCanvas = (tool: Tool, pos = { x: 250, y: 200 }) => {
    if (!activeTab) return;
    
    let label: string | undefined = undefined;
    let textObject = false;
    if (tool === 'text' || tool === 'note') {
        const text = window.prompt("Enter text:");
        if (text === null) {
            setActiveTool('select');
            return;
        }
        label = text;
        textObject = true;
    }

    const newObject: CanvasObject = {
        id: Date.now(),
        type: 'icon', 
        x: pos.x,
        y: pos.y,
        width: textObject ? Math.max((label?.length ?? 0) * 8 + 20, 100) : 120,
        height: textObject ? 60 : 80,
        color: tool === 'note' ? '#fff9db' : fillColor,
        stroke: strokeColor,
        label: label,
        icon: tool,
        strokeWidth,
        connectorStyle: { lineStyle: 'solid', startArrow: false, endArrow: tool === 'arrow' }
    };
     updateCurrentTabObjects([...activeTab.objects, newObject]);
     setActiveTool('select');
  }

  const handleDelete = () => {
      if (selectedObjects.length > 0 && activeTab) {
          const selectedIds = new Set(selectedObjects.map(o => o.id));
          const newObjects = activeTab.objects.filter(obj => !selectedIds.has(obj.id));
          updateCurrentTabObjects(newObjects);
          setSelectedObjects([]);
      }
  }
  
  const handleLayering = (direction: 'front' | 'back') => {
      if (selectedObjects.length !== 1 || !activeTab) return;
      const selectedObject = selectedObjects[0];
      const currentObjects = [...activeTab.objects];
      const index = currentObjects.findIndex(o => o.id === selectedObject.id);
      if (index === -1) return;

      const [item] = currentObjects.splice(index, 1);
      
      if (direction === 'front') {
          currentObjects.push(item);
      } else {
          currentObjects.unshift(item);
      }
      updateCurrentTabObjects(currentObjects);
  }

  const updateSelectedObjectConnectorStyle = (style: Partial<ConnectorStyle>) => {
      if (selectedObjects.length !== 1 || selectedObjects[0].type !== 'icon' || !activeTab) return;
      const selectedObject = selectedObjects[0];
      const newStyle = { ...selectedObject.connectorStyle, ...style };

      const updatedObjects = activeTab.objects.map(obj =>
          obj.id === selectedObject.id ? { ...obj, connectorStyle: newStyle } : obj
      );
      setSelectedObjects([{ ...selectedObject, connectorStyle: newStyle }]);
      updateCurrentTabObjects(updatedObjects);
  };

  const handleAddNewTab = () => {
    const newTabId = `tab-${Date.now()}`;
    const newTab: WhiteboardTab = {
      id: newTabId,
      name: 'Untitled',
      objects: [],
      history: [[]],
      historyIndex: 0,
      isSaved: true,
    };
    setTabs([...tabs, newTab]);
    setActiveTabId(newTabId);
  };

  const handleCloseTab = (tabIdToClose: string) => {
    const tabToClose = tabs.find(t => t.id === tabIdToClose);
    if (tabToClose && !tabToClose.isSaved) {
       if(!confirm('This tab has unsaved changes. Are you sure you want to close it?')) {
           return;
       }
    }

    setTabs(prev => {
        let newTabs = prev.filter(t => t.id !== tabIdToClose);
        if (newTabs.length === 0) {
            const defaultTabId = `tab-${Date.now()}`;
            const defaultTab: WhiteboardTab = { id: defaultTabId, name: 'Untitled', objects: [], history: [[]], historyIndex: 0, isSaved: true };
            newTabs = [defaultTab];
            setActiveTabId(defaultTabId);
        } else if (activeTabId === tabIdToClose) {
            setActiveTabId(newTabs[newTabs.length - 1].id);
        }
        return newTabs;
    });
  }

  const handleSave = async () => {
      if (!activeTab) return;
      const updatedTabs = tabs.map(tab => tab.id === activeTabId ? { ...tab, isSaved: true, name: tab.name.replace('*', '') } : tab);
      try {
        const content = JSON.stringify({tabs:updatedTabs,activeTabId});
        if (content.length > 5_000_000) throw new Error('This board is too large. Split the drawing into smaller boards before saving.');
        const json = JSON.stringify({action:'tool-state',key:'whiteboard',version:savedVersion.current,content});
        const payload = new Blob([json]);
        const body = payload.size > 1024 * 1024 ? JSON.stringify({uploadId: await stageUpload(payload)}) : json;
        const response=await fetch('/api/study',{method:'POST',headers:{'content-type':'application/json'},body});
        const result=await response.json();if(!response.ok)throw new Error(result.error);
        savedVersion.current=result.version;setTabs(updatedTabs);toast({title:'Whiteboard saved',description:'Your drawing and history are saved in SQLite.'});
      } catch(error) {toast({title:'Save failed',description:String(error),variant:'destructive'});}
  }

  const handleRename = () => {
    if (!activeTab) return;
    setRenameInput(activeTab.name.replace('*', ''));
    setRenameSheetOpen(true);
  }

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if(renameInput) {
        updateCurrentTab({ name: renameInput, isSaved: false });
    }
    setRenameSheetOpen(false);
  }
  
  const handleGroup = () => {
    if (selectedObjects.length < 2 || !activeTab) return;

    const groupX = Math.min(...selectedObjects.map(o => (o as CanvasObject).x));
    const groupY = Math.min(...selectedObjects.map(o => (o as CanvasObject).y));
    
    const group: CanvasObject = {
      id: Date.now(),
      type: 'icon',
      icon: 'group',
      x: groupX,
      y: groupY,
      width: 0, // will be calculated
      height: 0, // will be calculated
      color: 'transparent',
      stroke: 'transparent',
      children: selectedObjects.map(o => ({...o, x: (o as CanvasObject).x - groupX, y: (o as CanvasObject).y - groupY})) as CanvasObject[],
    };
    group.width = Math.max(...(group.children as CanvasObject[]).map(o => o.x + o.width));
    group.height = Math.max(...(group.children as CanvasObject[]).map(o => o.y + o.height));

    const selectedIds = new Set(selectedObjects.map(o => o.id));
    const remainingObjects = activeTab.objects.filter(o => !selectedIds.has(o.id));
    
    updateCurrentTabObjects([...remainingObjects, group]);
    setSelectedObjects([group]);
  };

  const handleUngroup = () => {
    if (selectedObjects.length !== 1 || selectedObjects[0].type !== 'icon' || selectedObjects[0].icon !== 'group' || !activeTab) return;
    const group = selectedObjects[0];
    if (!group.children) return;

    const ungroupedChildren = group.children.map(child => ({
        ...child,
        x: child.x + group.x,
        y: child.y + group.y
    }))

    const remainingObjects = activeTab.objects.filter(o => o.id !== group.id);
    updateCurrentTabObjects([...remainingObjects, ...ungroupedChildren]);
    setSelectedObjects(ungroupedChildren);
  };

  const getObjectBounds = (obj: WhiteboardObject): { minX: number; minY: number; maxX: number; maxY: number } => {
    if (obj.type === 'icon') {
      if (obj.icon === 'group' && obj.children) {
        let bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
        obj.children.forEach(child => {
          const childBounds = getObjectBounds({ ...child, x: obj.x + child.x, y: obj.y + child.y } as WhiteboardObject);
          bounds.minX = Math.min(bounds.minX, childBounds.minX);
          bounds.minY = Math.min(bounds.minY, childBounds.minY);
          bounds.maxX = Math.max(bounds.maxX, childBounds.maxX);
          bounds.maxY = Math.max(bounds.maxY, childBounds.maxY);
        });
        return bounds;
      }
      return { minX: obj.x, minY: obj.y, maxX: obj.x + obj.width, maxY: obj.y + obj.height };
    }
    if (obj.type === 'path') {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      obj.points.forEach(p => {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      });
      return { minX, minY, maxX, maxY };
    }
    return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  };

  const escapeXml = (str: string | undefined) => {
    if (!str) return '';
    return str.replace(/[<>&'"]/g, (c) => {
        switch (c) {
            case '<': return '&lt;';
            case '>': return '&gt;';
            case '&': return '&amp;';
            case '\'': return '&apos;';
            case '"': return '&quot;';
            default: return c;
        }
    });
  };

function isSafeSvgObject(object: WhiteboardObject, depth = 0): boolean {
  const isNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
  const isColor = (value: unknown) => typeof value === 'string' &&
    /^(?:#[0-9a-f]{3,8}|[a-z]+|rgba?\([0-9., %]+\))$/i.test(value);
  if (!object || depth > 32 || !isColor(object.color)) return false;
  if (object.type === 'path')
    return isNumber(object.strokeWidth) && Array.isArray(object.points) &&
      object.points.every(point => point && isNumber(point.x) && isNumber(point.y));
  if (object.type !== 'icon') return false;
  return [object.x, object.y, object.width, object.height].every(isNumber) &&
    isColor(object.stroke) &&
    (object.strokeWidth === undefined || isNumber(object.strokeWidth)) &&
    (object.label === undefined || typeof object.label === 'string') &&
    (object.children === undefined ||
      (Array.isArray(object.children) && object.children.every(child => isSafeSvgObject(child, depth + 1))));
}

const objectToSVG = (obj: WhiteboardObject): string => {
    let strokeDasharray = '';
    if (obj.type === 'icon' && obj.connectorStyle) {
        if (obj.connectorStyle.lineStyle === 'dashed') strokeDasharray = 'stroke-dasharray="8, 8"';
        if (obj.connectorStyle.lineStyle === 'dotted') strokeDasharray = `stroke-dasharray="${obj.strokeWidth}, ${obj.strokeWidth! * 2}"`;
    }

    if (obj.type === 'path') {
        const pathData = obj.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
        return `<path d="${pathData}" stroke="${obj.color}" stroke-width="${obj.strokeWidth}" fill="none" stroke-linecap="round" stroke-linejoin="round" />`;
    }

    if (obj.type === 'icon') {
        let elements: string[] = [];
        const { x, y, width, height, color, stroke, icon, label, strokeWidth, connectorStyle, children } = obj;

        if (icon === 'group' && children) {
            return `<g transform="translate(${x}, ${y})">${children.map(c => objectToSVG({...c, x: c.x-x, y:c.y-y})).join('\n')}</g>`;
        }
        
        let labelElement = '';
        if (label && icon !== 'text' && icon !== 'lambda') {
            labelElement = `<text x="${x + width / 2}" y="${y + height / 2}" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle" dominant-baseline="middle" fill="${stroke}">${escapeXml(label)}</text>`;
        }

        switch (icon) {
            case 'rect': case 'note': case 'server': case 'container': case 'vpc': case 'lb': case 'waf': case 'queue': case 'topic': case 'mobile': case 'web': case 'lock':
                elements.push(`<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" ${strokeDasharray} />`);
                break;
            case 'circle':
                elements.push(`<circle cx="${x + width / 2}" cy="${y + height / 2}" r="${Math.min(width, height) / 2}" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" ${strokeDasharray} />`);
                break;
            case 'triangle':
                elements.push(`<polygon points="${x + width/2},${y} ${x + width},${y + height} ${x},${y + height}" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" ${strokeDasharray} />`);
                break;
            case 'database': case 'rds': case 'nosql':
                const topEllipseY = y + height * 0.2;
                const bottomEllipseY = y + height * 0.8;
                const ellipseH = height * 0.4;
                const rx = width / 2;
                const ry = ellipseH / 2;
                const cx = x + rx;
                elements.push(`<ellipse cx="${cx}" cy="${topEllipseY}" rx="${rx}" ry="${ry}" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" />`);
                elements.push(`<path d="M ${x} ${topEllipseY} V ${bottomEllipseY} A ${rx} ${ry} 0 0 0 ${x+width} ${bottomEllipseY} V ${topEllipseY}" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" />`);
                elements.push(`<ellipse cx="${cx}" cy="${topEllipseY}" rx="${rx}" ry="${ry}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}" />`);
                break;
            case 'bucket':
                 elements.push(`<path d="M ${x} ${y} L ${x + width} ${y} L ${x + width - 10} ${y + height} L ${x + 10} ${y + height} Z" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" />`);
                 break;
            case 'lambda':
                elements.push(`<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" />`);
                elements.push(`<text x="${x + width / 2}" y="${y + height / 2}" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle" dominant-baseline="middle" fill="${stroke}">λ</text>`);
                break;
            case 'k8s':
                const k8s_cx = x + width / 2;
                const k8s_cy = y + height / 2;
                const k8s_radius = Math.min(width, height) / 2;
                let k8s_points = [];
                for (let i = 0; i < 7; i++) {
                    k8s_points.push(`${k8s_cx + k8s_radius * Math.cos(i * 2 * Math.PI / 7)},${k8s_cy + k8s_radius * Math.sin(i * 2 * Math.PI / 7)}`);
                }
                elements.push(`<polygon points="${k8s_points.join(' ')}" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" />`);
                break;
            case 'cloud': case 'internet':
                elements.push(`<path d="M ${x + width * 0.2},${y + height * 0.6} C ${x},${y + height} ${x + width * 0.4},${y + height * 1.2} ${x + width * 0.6},${y + height * 0.9} C ${x + width * 0.7},${y + height * 1.1} ${x + width},${y + height} ${x + width * 0.9},${y + height * 0.7} C ${x + width * 1.1},${y + height * 0.4} ${x + width * 0.8},${y + height * 0.2} ${x + width * 0.6},${y + height * 0.4} C ${x + width * 0.5},${y + height * 0.1} ${x + width * 0.2},${y + height * 0.2} ${x + width * 0.2},${y + height * 0.6} Z" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" />`);
                break;
            case 'user':
                elements.push(`<circle cx="${x + width/2}" cy="${y + height/3}" r="${Math.min(width,height)/4}" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" />`);
                elements.push(`<path d="M ${x},${y+height} A ${width/2},${height/2} 0 0 1 ${x+width},${y+height}" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" />`);
                break;
            case 'arrow':
                const midY = y + height / 2;
                elements.push(`<line x1="${x}" y1="${midY}" x2="${x + width}" y2="${midY}" stroke="${stroke}" stroke-width="${strokeWidth}" ${strokeDasharray} marker-end="${connectorStyle?.endArrow ? `url(#arrowhead-${stroke.replace('#', '')})` : ''}" marker-start="${connectorStyle?.startArrow ? `url(#arrowhead-start-${stroke.replace('#', '')})` : ''}" />`);
                break;
            case 'connector':
                elements.push(`<path d="M ${x},${y + height} C ${x + width/2},${y + height} ${x + width/2},${y} ${x + width},${y}" stroke="${stroke}" stroke-width="${strokeWidth}" fill="none" ${strokeDasharray} marker-end="${connectorStyle?.endArrow ? `url(#arrowhead-${stroke.replace('#', '')})` : ''}" marker-start="${connectorStyle?.startArrow ? `url(#arrowhead-start-${stroke.replace('#', '')})` : ''}" />`);
                break;
            case 'text':
                elements.push(`<text x="${x + width / 2}" y="${y + height / 2}" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle" dominant-baseline="middle" fill="${stroke}">${escapeXml(label)}</text>`);
                break;
            default:
                elements.push(`<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}" ${strokeDasharray} />`);
        }
        
        elements.push(labelElement);
        return elements.join('\n');
    }
    return '';
};

const objectsToSVG = (objects: WhiteboardObject[]) => {
    const allStrokes = new Set<string>();
    objects.forEach(obj => {
        if(obj.type === 'icon' && obj.stroke) allStrokes.add(obj.stroke);
        if(obj.type === 'path' && obj.color) allStrokes.add(obj.color);
    });

    const defs = `<defs>
        ${Array.from(allStrokes).map(stroke => `
            <marker id="arrowhead-${stroke.replace('#', '')}" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
                <polygon points="0 0, 10 3.5, 0 7" fill="${stroke}" />
            </marker>
            <marker id="arrowhead-start-${stroke.replace('#', '')}" markerWidth="10" markerHeight="7" refX="0" refY="3.5" orient="auto">
                <polygon points="10 0, 0 3.5, 10 7" fill="${stroke}" />
            </marker>
        `).join('\n')}
    </defs>`;
    
    const svgElements = objects.map(obj => objectToSVG(obj)).join('\n');
    return `${defs}\n${svgElements}`;
};


  const exportAs = (format: 'svg' | 'png' | 'pdf') => {
      const canvas = canvasRef.current;
      if (!canvas || !activeTab) return;

      if (!activeTab.objects.every(object => isSafeSvgObject(object))) {
        toast({ title: 'Export unavailable', description: 'The board contains invalid drawing data.', variant: 'destructive' });
        return;
      }
      let bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
      if (activeTab.objects.length === 0) {
        bounds = { minX: 0, minY: 0, maxX: 500, maxY: 300 };
      } else {
        activeTab.objects.forEach(obj => {
          const objBounds = getObjectBounds(obj);
          bounds.minX = Math.min(bounds.minX, objBounds.minX);
          bounds.minY = Math.min(bounds.minY, objBounds.minY);
          bounds.maxX = Math.max(bounds.maxX, objBounds.maxX);
          bounds.maxY = Math.max(bounds.maxY, objBounds.maxY);
        });
      }

      const padding = 20;
      const contentWidth = bounds.maxX - bounds.minX;
      const contentHeight = bounds.maxY - bounds.minY;
      
      const svgWidth = contentWidth + padding * 2;
      const svgHeight = contentHeight + padding * 2;
      if (![svgWidth, svgHeight].every(value => Number.isFinite(value) && value > 0) ||
          (format !== 'svg' && (svgWidth > 8192 || svgHeight > 8192 || svgWidth * svgHeight > 16_000_000))) {
        toast({ title: 'Export too large', description: 'Use SVG or reduce the drawing area.', variant: 'destructive' });
        return;
      }
      const svgContent = objectsToSVG(activeTab.objects);
      const svgData = `<svg xmlns="http://www.w3.org/2000/svg" width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}">
        <g transform="translate(${-bounds.minX + padding}, ${-bounds.minY + padding})">
          ${svgContent}
        </g>
      </svg>`;
      const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
      const svgUrl = URL.createObjectURL(svgBlob);


      if (format === 'svg') {
          const link = document.createElement('a');
          link.href = svgUrl;
          link.download = `${activeTab.name}.svg`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(svgUrl);
      } else {
        const img = new Image();
        img.onerror = () => {
          URL.revokeObjectURL(svgUrl);
          toast({ title: 'Could not render the drawing', variant: 'destructive' });
        };
        img.onload = () => {
          try {
          const tempCanvas = document.createElement('canvas');
          tempCanvas.width = svgWidth;
          tempCanvas.height = svgHeight;
          const tempCtx = tempCanvas.getContext('2d');
          if (!tempCtx) return;

          tempCtx.clearRect(0, 0, tempCanvas.width, tempCanvas.height);
          tempCtx.drawImage(img, 0, 0);
          
          if (format === 'png') {
            tempCanvas.toBlob(blob => {
              if (blob) {
                const pngUrl = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = pngUrl;
                link.download = `${activeTab.name}.png`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(pngUrl);
              }
            });
          } else if (format === 'pdf') {
              const dataUrl = tempCanvas.toDataURL('image/png');
              const pdf = new jsPDF({
                orientation: svgWidth > svgHeight ? 'l' : 'p',
                unit: 'px',
                format: [svgWidth, svgHeight]
              });
              pdf.addImage(dataUrl, 'PNG', 0, 0, svgWidth, svgHeight);
              pdf.save(`${activeTab.name}.pdf`);
          }
          } finally {
            URL.revokeObjectURL(svgUrl);
          }
        };
        img.src = svgUrl;
      }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
            e.preventDefault();
            handleUndo();
        } else if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
            e.preventDefault();
            handleRedo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
            e.preventDefault();
            if (e.shiftKey) {
                handleUngroup();
            } else {
                handleGroup();
            }
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
            if (document.activeElement?.tagName.toLowerCase() !== 'input' && document.activeElement?.tagName.toLowerCase() !== 'textarea') {
                e.preventDefault();
                handleDelete();
            }
        } else if (e.key === ' ' && activeTool !== 'pan') {
            if (document.activeElement?.tagName.toLowerCase() !== 'input' && document.activeElement?.tagName.toLowerCase() !== 'textarea') {
                if (!isPanning) {
                    if(canvasRef.current) canvasRef.current.style.cursor = 'grab';
                }
            }
        }
    };
    
    const handleKeyUp = (e: KeyboardEvent) => {
        if (e.key === ' ') {
          if(canvasRef.current) canvasRef.current.style.cursor = '';
        }
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    }
  }, [activeTab, selectedObjects, isPanning, activeTool]);

  useEffect(() => {
    Object.values(libraryItems).flat().forEach(item => {
        const canvas = document.getElementById(`icon-${item.icon}`) as HTMLCanvasElement;
        if(canvas) {
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.clearRect(0,0,canvas.width, canvas.height);
                drawIcon(ctx, item.icon, 5, 5, canvas.width - 10, canvas.height - 10, 'transparent', '#1e293b');
            }
        }
    })
  }, []);

  const isConnectorSelected = selectedObjects.length === 1 && selectedObjects[0].type === 'icon' && (selectedObjects[0].icon === 'arrow' || selectedObjects[0].icon === 'connector');
  
  const zoomToFit = useCallback(() => {
    if (!activeTab || activeTab.objects.length === 0 || !canvasRef.current) {
        setScale(1);
        setOffset({ x: 0, y: 0 });
        return;
    }
    const canvas = canvasRef.current;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    
    activeTab.objects.forEach(obj => {
        const objBounds = getObjectBounds(obj);
        minX = Math.min(minX, objBounds.minX);
        minY = Math.min(minY, objBounds.minY);
        maxX = Math.max(maxX, objBounds.maxX);
        maxY = Math.max(maxY, objBounds.maxY);
    });

    const contentWidth = maxX - minX;
    const contentHeight = maxY - minY;
    
    if (contentWidth === 0 || contentHeight === 0) return;

    const canvasWidth = canvas.width;
    const canvasHeight = canvas.height;
    const padding = 50;

    const scaleX = (canvasWidth - padding * 2) / contentWidth;
    const scaleY = (canvasHeight - padding * 2) / contentHeight;
    const newScale = Math.min(scaleX, scaleY, 2); // Cap max zoom-to-fit at 2x

    const newOffsetX = (canvasWidth - contentWidth * newScale) / 2 - minX * newScale;
    const newOffsetY = (canvasHeight - contentHeight * newScale) / 2 - minY * newScale;

    setScale(newScale);
    setOffset({ x: newOffsetX, y: newOffsetY });
  }, [activeTab]);

  const isGroupButtonDisabled = selectedObjects.length < 2;
  const isUngroupButtonDisabled = !(selectedObjects.length === 1 && selectedObjects[0].type === 'icon' && selectedObjects[0].icon === 'group');

  return (
    <main className="flex-1 overflow-hidden p-0 lg:p-0 custom-scrollbar relative">
      <div className="flex flex-col h-[calc(100vh-65px)] bg-slate-100 dark:bg-slate-950 overflow-hidden">
        {/* Tabs Bar */}
        <div className="h-10 bg-slate-200 dark:bg-slate-900 flex items-center px-2 gap-1 overflow-x-auto no-scrollbar border-b border-slate-300 dark:border-slate-800">
          {tabs.map(tab => (
            <div
              key={tab.id}
              onClick={() => setActiveTabId(tab.id)}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 text-xs rounded-t-lg cursor-pointer transition-colors border-r border-slate-300 dark:border-slate-800 min-w-[120px] max-w-[200px]",
                activeTabId === tab.id
                  ? "bg-white dark:bg-slate-800 text-blue-600 font-bold shadow-sm"
                  : "bg-slate-100 dark:bg-slate-900 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800"
              )}
            >
              <span className="truncate flex-1">{tab.name}{!tab.isSaved ? '*' : ''}</span>
              <button
                onClick={(e) => { e.stopPropagation(); handleCloseTab(tab.id); }}
                className="hover:text-red-500"
              >
                <X size={12} />
              </button>
            </div>
          ))}
          <button onClick={handleAddNewTab} className="p-1 hover:bg-slate-300 dark:hover:bg-slate-800 rounded">
            <Plus size={14} />
          </button>
        </div>

        {/* Toolbar */}
        <div className="h-12 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center px-4 justify-between shrink-0 shadow-sm z-10">
            <div className="flex items-center gap-2">
                <Button title="Select (V)" variant={activeTool === 'select' ? "secondary" : "ghost"} size="icon" className="h-8 w-8" onClick={() => setActiveTool('select')}><MousePointer2 size={18} /></Button>
                <Button title="Pan (Hold Space or Middle Mouse)" variant={activeTool === 'pan' ? "secondary" : "ghost"} size="icon" className="h-8 w-8" onClick={() => setActiveTool('pan')}><Move size={18} /></Button>
                <Button title="Free Draw" variant={activeTool === 'draw' ? "secondary" : "ghost"} size="icon" className="h-8 w-8" onClick={() => setActiveTool('draw')}><Pencil size={18} /></Button>
                <Button title="Eraser Brush" variant={activeTool === 'eraser' ? "secondary" : "ghost"} size="icon" className="h-8 w-8" onClick={() => setActiveTool('eraser')}><Eraser size={18} /></Button>
                <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mx-1"></div>
                 {shapeTools.map(({ tool, title, icon }) => (
                    <Button key={tool} title={title} variant={activeTool === tool ? "secondary" : 'ghost'} size="icon" className="h-8 w-8" onClick={() => setActiveTool(tool)}>
                      {React.cloneElement(icon, { size: 18 })}
                    </Button>
                ))}
                 <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mx-1"></div>
                 <Button title="Delete Selected (Del)" variant="ghost" size="icon" className="h-8 w-8 text-slate-500" onClick={handleDelete} disabled={selectedObjects.length === 0}><Trash2 size={18}/></Button>
            </div>
            <div className="flex items-center gap-3">
                 <div className="flex items-center gap-1 border border-slate-200 dark:border-slate-700 rounded p-1 bg-slate-50 dark:bg-slate-900 relative">
                    <Label htmlFor="fill-color-picker" className="sr-only">Fill Color</Label>
                    <div className="w-4 h-4 border border-slate-300 rounded-sm" style={{ backgroundColor: fillColor }}></div>
                    <input id="fill-color-picker" className="w-6 h-6 opacity-0 absolute cursor-pointer" title="Fill Color" type="color" value={fillColor} onChange={(e) => setFillColor(e.target.value)} />
                </div>
                <div className="flex items-center gap-1 border border-slate-200 dark:border-slate-700 rounded p-1 bg-slate-50 dark:bg-slate-900 relative">
                    <Label htmlFor="stroke-color-picker" className="sr-only">Stroke Color</Label>
                    <div className="w-4 h-4 border-2 border-slate-300 rounded-sm" style={{ borderColor: strokeColor }}></div>
                    <input id="stroke-color-picker" className="w-6 h-6 opacity-0 absolute cursor-pointer" title="Stroke Color" type="color" value={strokeColor} onChange={(e) => setStrokeColor(e.target.value)} />
                </div>
                 <div className="w-48">
                    <Slider
                      value={[strokeWidth]}
                      onValueChange={(val) => setStrokeWidth(val[0])}
                      min={1} max={20} step={1}
                      title={`Stroke Width: ${strokeWidth}px`}
                    />
                 </div>
                 {isConnectorSelected && (
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button icon={Palette} variant="outline" size="sm" className="h-8">Style</Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-64">
                       <div className="grid gap-4">
                        <div className="space-y-2">
                          <h4 className="font-medium leading-none">Connector Style</h4>
                        </div>
                        <div className="grid gap-2">
                          <div className="grid grid-cols-3 items-center gap-4">
                            <Label>Line</Label>
                            <Select
                                value={ (selectedObjects[0] as CanvasObject)?.connectorStyle?.lineStyle || 'solid'}
                                onValueChange={(value) => updateSelectedObjectConnectorStyle({ lineStyle: value as any })}
                            >
                                <SelectTrigger className="col-span-2 h-8">
                                <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="solid">Solid</SelectItem>
                                    <SelectItem value="dashed">Dashed</SelectItem>
                                    <SelectItem value="dotted">Dotted</SelectItem>
                                </SelectContent>
                            </Select>
                          </div>
                          <div className="grid grid-cols-3 items-center gap-4">
                            <Label>Arrows</Label>
                            <div className="col-span-2 flex gap-1">
                                <Button size="icon" variant={(selectedObjects[0] as CanvasObject)?.connectorStyle?.startArrow ? 'secondary' : 'ghost'} className="h-8 w-8" onClick={() => updateSelectedObjectConnectorStyle({ startArrow: !(selectedObjects[0] as CanvasObject)?.connectorStyle?.startArrow })}>
                                    <ArrowLeft />
                                </Button>
                                 <Button size="icon" variant={(selectedObjects[0] as CanvasObject)?.connectorStyle?.endArrow ? 'secondary' : 'ghost'} className="h-8 w-8" onClick={() => updateSelectedObjectConnectorStyle({ endArrow: !(selectedObjects[0] as CanvasObject)?.connectorStyle?.endArrow })}>
                                    <ArrowRight />
                                </Button>
                                <Button size="icon" variant={(selectedObjects[0] as CanvasObject)?.connectorStyle?.startArrow && (selectedObjects[0] as CanvasObject)?.connectorStyle?.endArrow ? 'secondary' : 'ghost'} className="h-8 w-8" onClick={() => {
                                    const both = (selectedObjects[0] as CanvasObject)?.connectorStyle?.startArrow && (selectedObjects[0] as CanvasObject)?.connectorStyle?.endArrow;
                                    updateSelectedObjectConnectorStyle({ startArrow: !both, endArrow: !both });
                                }}>
                                    <ChevronsRightLeft />
                                </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </PopoverContent>
                  </Popover>
                 )}
                <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mx-1"></div>
                <Button variant="ghost" className="p-1.5 h-auto text-slate-500" title="Group (Ctrl+G)" onClick={handleGroup} disabled={isGroupButtonDisabled}><GroupIcon size={18}/></Button>
                <Button variant="ghost" className="p-1.5 h-auto text-slate-500" title="Ungroup (Ctrl+Shift+G)" onClick={handleUngroup} disabled={isUngroupButtonDisabled}><Ungroup size={18}/></Button>
                <Button variant="ghost" className="p-1.5 h-auto text-slate-500" title="Bring to Front" onClick={() => handleLayering('front')} disabled={selectedObjects.length !== 1}><Layers className="rotate-180" size={18}/></Button>
                <Button variant="ghost" className="p-1.5 h-auto text-slate-500" title="Send to Back" onClick={() => handleLayering('back')} disabled={selectedObjects.length !== 1}><Layers size={18}/></Button>
                <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mx-1"></div>
                 <Button variant="ghost" className="p-1.5 h-auto text-slate-500" title="Undo (Ctrl+Z)" onClick={handleUndo} disabled={activeTab ? activeTab.historyIndex <= 0 : true}><Undo size={18}/></Button>
                <Button variant="ghost" className="p-1.5 h-auto text-slate-500" title="Redo (Ctrl+Y)" onClick={handleRedo} disabled={activeTab ? activeTab.historyIndex >= activeTab.history.length - 1 : true}><Redo size={18}/></Button>

                 <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mx-1"></div>
                <Popover>
                    <PopoverTrigger asChild>
                        <Button variant="ghost" className="p-1.5 h-auto text-slate-500" title="Background Style"><Grid size={18}/></Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-2">
                        <div className="flex gap-1">
                            <Button variant={backgroundStyle === 'none' ? 'secondary' : 'ghost'} size="icon" onClick={() => setBackgroundStyle('none')}><X size={18}/></Button>
                            <Button variant={backgroundStyle === 'dots' ? 'secondary' : 'ghost'} size="icon" onClick={() => setBackgroundStyle('dots')}><Dot size={18}/></Button>
                            <Button variant={backgroundStyle === 'grid' ? 'secondary' : 'ghost'} size="icon" onClick={() => setBackgroundStyle('grid')}><Grid size={18}/></Button>
                        </div>
                    </PopoverContent>
                </Popover>

                <Button variant="ghost" className="p-1.5 h-auto text-slate-500" title="Rename Board" onClick={handleRename}><PenLine size={18}/></Button>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button className="flex items-center gap-2"><Download size={16}/> Export</Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-40">
                    <div className="grid gap-2">
                      <Button icon={Download} variant="ghost" onClick={() => exportAs('png')}>Export as PNG</Button>
                      <Button icon={Download} variant="ghost" onClick={() => exportAs('svg')}>Export as SVG</Button>
                      <Button icon={Download} variant="ghost" onClick={() => exportAs('pdf')}>Export as PDF</Button>
                    </div>
                  </PopoverContent>
                </Popover>
                 <Button className="flex items-center gap-2" onClick={handleSave}><Save size={16}/> Save</Button>
            </div>
        </div>

        <div className="flex-1 flex overflow-hidden">
          {/* Library Sidebar */}
          <div className="w-64 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col">
             <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
                <div className="space-y-6">
                    {Object.entries(libraryItems).map(([category, items]) => (
                        <div key={category}>
                            <h3 className="text-xs font-bold text-slate-400 uppercase mb-3">{category}</h3>
                            <div className="grid grid-cols-4 gap-2">
                                {items.map(item => (
                                    <button 
                                        key={item.name} 
                                        className="aspect-square flex flex-col items-center justify-center p-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded hover:border-blue-500 hover:shadow-sm transition-all group" 
                                        title={item.name}
                                        onClick={() => addObjectToCanvas(item)}
                                    >
                                       <div className="w-6 h-6 flex items-center justify-center text-slate-600 dark:text-slate-300 group-hover:text-blue-600">
                                            <canvas id={`icon-${item.icon}`} width="40" height="30" className="w-full h-full"></canvas>
                                        </div>
                                        <span className="text-[9px] text-slate-500 mt-1 truncate w-full text-center">{item.name}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
          </div>
          {/* Main Canvas Area */}
          <div ref={containerRef} className="flex-1 relative bg-slate-100 dark:bg-slate-900/50 overflow-hidden">
             <canvas 
                ref={canvasRef} 
                className={cn("absolute inset-0 w-full h-full", 
                    activeTool === 'pan' && (isPanning ? 'cursor-grabbing' : 'cursor-grab'),
                    activeTool === 'select' && 'cursor-default', 
                    activeTool === 'draw' && 'cursor-crosshair', 
                    activeTool === 'eraser' && 'cursor-crosshair'
                 )}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={(e) => handleMouseUp(e)}
                onMouseLeave={(e) => handleMouseUp(e)}
                onDoubleClick={handleDoubleClick}
                onWheel={handleWheel}
              />
               <div className="absolute bottom-6 right-6 flex flex-col gap-2 bg-white dark:bg-slate-800 p-1 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700">
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="Zoom In" onClick={() => setScale(s => s * 1.2)}><ZoomIn size={20} /></Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="Zoom to Fit" onClick={zoomToFit}><Maximize size={20} /></Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="Zoom Out" onClick={() => setScale(s => s / 1.2)}><ZoomOut size={20} /></Button>
                </div>
          </div>
        </div>
      </div>
      <Sheet open={isRenameSheetOpen} onOpenChange={setRenameSheetOpen}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>Rename Board</SheetTitle>
            <SheetDescription>
              Enter a new name for your whiteboard.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleRenameSubmit}>
            <div className="py-4">
              <Input 
                id="rename-input" 
                value={renameInput} 
                onChange={(e) => setRenameInput(e.target.value)} 
                placeholder="My Awesome Diagram"
              />
            </div>
            <SheetFooter>
              <Button icon={Save} type="submit">Save Name</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </main>
  );
}
