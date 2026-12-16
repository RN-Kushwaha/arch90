
'use client';

import { Network, Save, X, Maximize, Move, PanelLeft, Plus, ZoomIn, ZoomOut } from "lucide-react";
import React, { useState, useRef, useEffect, useCallback, WheelEvent, PointerEvent } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent as DialogContentNonSheet, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter, SheetTrigger } from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { Slider } from '@/components/ui/slider';


const defaultDiagrams = {
  'core-architectures': {
    category: "Core Architectures",
    items: {
      microservices: {
        label: "Microservice Architecture",
        svg: (
          <svg width="800" height="600" viewBox="0 0 800 600" xmlns="http://www.w3.org/2000/svg">
            <defs><marker id="arrow" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="#64748b"></path></marker></defs>
            <rect x="50" y="250" width="120" height="80" rx="8" fill="#eff6ff" stroke="#3b82f6" strokeWidth="2"></rect><text x="110" y="295" textAnchor="middle" fill="#1e40af" fontSize="14" fontWeight="bold">API Gateway</text>
            <rect x="250" y="100" width="140" height="70" rx="6" fill="#f0fdf4" stroke="#22c55e" strokeWidth="2"></rect><text x="320" y="140" textAnchor="middle" fill="#15803d" fontSize="14" fontWeight="bold">User Service</text>
            <rect x="250" y="255" width="140" height="70" rx="6" fill="#f0fdf4" stroke="#22c55e" strokeWidth="2"></rect><text x="320" y="295" textAnchor="middle" fill="#15803d" fontSize="14" fontWeight="bold">Order Service</text>
            <rect x="250" y="410" width="140" height="70" rx="6" fill="#f0fdf4" stroke="#22c55e" strokeWidth="2"></rect><text x="320" y="450" textAnchor="middle" fill="#15803d" fontSize="14" fontWeight="bold">Payment Service</text>
            <rect x="480" y="50" width="60" height="500" rx="10" fill="#fffbeb" stroke="#f59e0b" strokeWidth="2"></rect><text x="510" y="300" textAnchor="middle" fill="#b45309" fontSize="16" fontWeight="bold" style={{writingMode: 'vertical-rl'}}>Kafka Event Bus</text>
            <rect x="620" y="150" width="140" height="70" rx="6" fill="#f5f3ff" stroke="#8b5cf6" strokeWidth="2"></rect><text x="690" y="190" textAnchor="middle" fill="#6d28d9" fontSize="14" fontWeight="bold">Notification</text>
            <rect x="620" y="350" width="140" height="70" rx="6" fill="#f5f3ff" stroke="#8b5cf6" strokeWidth="2"></rect><text x="690" y="390" textAnchor="middle" fill="#6d28d9" fontSize="14" fontWeight="bold">Analytics</text>
            <line x1="170" y1="270" x2="250" y2="135" stroke="#94a3b8" strokeWidth="2" markerEnd="url(#arrow)"></line><line x1="170" y1="290" x2="250" y2="290" stroke="#94a3b8" strokeWidth="2" markerEnd="url(#arrow)"></line>
            <line x1="170" y1="310" x2="250" y2="445" stroke="#94a3b8" strokeWidth="2" markerEnd="url(#arrow)"></line><line x1="390" y1="135" x2="480" y2="135" stroke="#f59e0b" strokeWidth="2" markerEnd="url(#arrow)" strokeDasharray="5,5"></line>
            <line x1="390" y1="290" x2="480" y2="290" stroke="#f59e0b" strokeWidth="2" markerEnd="url(#arrow)" strokeDasharray="5,5"></line><line x1="390" y1="445" x2="480" y2="445" stroke="#f59e0b" strokeWidth="2" markerEnd="url(#arrow)" strokeDasharray="5,5"></line>
            <line x1="540" y1="185" x2="620" y2="185" stroke="#f59e0b" strokeWidth="2" markerEnd="url(#arrow)" strokeDasharray="5,5"></line><line x1="540" y1="385" x2="620" y2="385" stroke="#f59e0b" strokeWidth="2" markerEnd="url(#arrow)" strokeDasharray="5,5"></line>
          </svg>
        )
      },
      'monolith-vs-microservices': {
        label: "Monolith vs Microservices",
        svg: (
          <svg width="800" height="400" viewBox="0 0 800 400" xmlns="http://www.w3.org/2000/svg">
            <defs><marker id="arrow" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="#64748b"></path></marker></defs>
            <text x="150" y="40" textAnchor="middle" fontSize="18" fontWeight="bold">Monolithic</text>
            <rect x="50" y="60" width="200" height="250" rx="10" fill="#f1f5f9" stroke="#64748b" strokeWidth="2" />
            <rect x="75" y="80" width="150" height="50" fill="#e2e8f0" /><text x="150" y="110" textAnchor="middle">User Interface</text>
            <rect x="75" y="140" width="150" height="50" fill="#e2e8f0" /><text x="150" y="170" textAnchor="middle">Business Logic</text>
            <rect x="75" y="200" width="150" height="50" fill="#e2e8f0" /><text x="150" y="230" textAnchor="middle">Data Access</text>
            <rect x="75" y="260" width="150" height="30" fill="#cbd5e1" /><text x="150" y="280" textAnchor="middle">Database</text>

            <text x="600" y="40" textAnchor="middle" fontSize="18" fontWeight="bold">Microservices</text>
            <rect x="400" y="150" width="100" height="60" rx="6" fill="#f0fdf4" stroke="#22c55e" /><text x="450" y="185" textAnchor="middle">Users</text>
            <rect x="550" y="150" width="100" height="60" rx="6" fill="#f0fdf4" stroke="#22c55e" /><text x="600" y="185" textAnchor="middle">Orders</text>
            <rect x="700" y="150" width="100" height="60" rx="6" fill="#f0fdf4" stroke="#22c55e" /><text x="750" y="185" textAnchor="middle">Payments</text>
            <rect x="400" y="220" width="100" height="30" fill="#bbf7d0" /><rect x="550" y="220" width="100" height="30" fill="#bbf7d0" /><rect x="700" y="220" width="100" height="30" fill="#bbf7d0" />
            <rect x="550" y="70" width="100" height="60" rx="6" fill="#eff6ff" stroke="#3b82f6" /><text x="600" y="105" textAnchor="middle">API Gateway</text>
            <line x1="600" y1="130" x2="450" y2="150" stroke="#94a3b8" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="600" y1="130" x2="600" y2="150" stroke="#94a3b8" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="600" y1="130" x2="750" y2="150" stroke="#94a3b8" strokeWidth="1.5" markerEnd="url(#arrow)" />
          </svg>
        )
      },
      'event-driven': {
        label: "Event-Driven Architecture",
        svg: (
          <svg width="800" height="600" viewBox="0 0 800 600" xmlns="http://www.w3.org/2000/svg">
            <defs><marker id="arrow-event" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="#f59e0b"></path></marker></defs>
            <rect x="20" y="100" width="150" height="70" rx="8" fill="#f0fdf4" stroke="#22c55e" strokeWidth="2"></rect><text x="95" y="130" textAnchor="middle" fill="#15803d" fontSize="14" fontWeight="bold">Order Service</text><text x="95" y="150" textAnchor="middle" fill="#15803d" fontSize="12">(Producer)</text>
            <rect x="50" y="400" width="150" height="70" rx="8" fill="#f5f3ff" stroke="#8b5cf6" strokeWidth="2"></rect><text x="125" y="430" textAnchor="middle" fill="#6d28d9" fontSize="14" fontWeight="bold">Inventory Service</text><text x="125" y="450" textAnchor="middle" fill="#6d28d9" fontSize="12">(Consumer)</text>
            <rect x="600" y="100" width="150" height="70" rx="8" fill="#f5f3ff" stroke="#8b5cf6" strokeWidth="2"></rect><text x="675" y="130" textAnchor="middle" fill="#6d28d9" fontSize="14" fontWeight="bold">Notification</text><text x="675" y="150" textAnchor="middle" fill="#6d28d9" fontSize="12">(Consumer)</text>
            <rect x="620" y="400" width="150" height="70" rx="8" fill="#f5f3ff" stroke="#8b5cf6" strokeWidth="2"></rect><text x="695" y="430" textAnchor="middle" fill="#6d28d9" fontSize="14" fontWeight="bold">Analytics Service</text><text x="695" y="450" textAnchor="middle" fill="#6d28d9" fontSize="12">(Consumer)</text>
            <rect x="250" y="250" width="300" height="100" rx="10" fill="#fffbeb" stroke="#f59e0b" strokeWidth="2.5"></rect><text x="400" y="305" textAnchor="middle" fill="#b45309" fontSize="20" fontWeight="bold">Event Bus (Kafka)</text>
            <text x="400" y="230" textAnchor="middle" fill="#b45309" fontSize="14">Order Created Event</text>
            <line x1="170" y1="135" x2="250" y2="280" stroke="#f59e0b" strokeWidth="2" markerEnd="url(#arrow-event)" strokeDasharray="6,4"></line><text x="180" y="200" fill="#b45309" fontSize="12">1. Publish</text>
            <line x1="550" y1="280" x2="600" y2="135" stroke="#8b5cf6" strokeWidth="2" markerEnd="url(#arrow-event)" strokeDasharray="6,4"></line><text x="560" y="200" fill="#6d28d9" fontSize="12">2. Consume</text>
            <line x1="250" y1="320" x2="200" y2="435" stroke="#8b5cf6" strokeWidth="2" markerEnd="url(#arrow-event)" strokeDasharray="6,4"></line><text x="210" y="370" fill="#6d28d9" fontSize="12">2. Consume</text>
            <line x1="550" y1="320" x2="620" y2="435" stroke="#8b5cf6" strokeWidth="2" markerEnd="url(#arrow-event)" strokeDasharray="6,4"></line><text x="580" y="370" fill="#6d28d9" fontSize="12">2. Consume</text>
          </svg>
        ),
      },
    },
  },
  'cloud-patterns': {
    category: "Cloud Patterns",
    items: {
      network: {
        label: "Network Architecture",
        svg: (
           <svg width="800" height="600" viewBox="0 0 800 600" xmlns="http://www.w3.org/2000/svg">
            <defs><marker id="arrow-net" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="#64748b"></path></marker></defs>
            <rect x="20" y="20" width="760" height="560" rx="15" fill="none" stroke="#a1a1aa" strokeWidth="2" strokeDasharray="10 5" />
            <text x="400" y="55" textAnchor="middle" fill="#a1a1aa" fontSize="16" fontWeight="bold">AWS VPC</text>
            <rect x="50" y="80" width="340" height="480" rx="10" fill="#f1f5f9" stroke="#94a3b8" strokeWidth="2" /><text x="220" y="110" textAnchor="middle" fill="#475569" fontWeight="bold">Public Subnet</text>
            <rect x="410" y="80" width="340" height="480" rx="10" fill="#fafafa" stroke="#94a3b8" strokeWidth="2" /><text x="580" y="110" textAnchor="middle" fill="#475569" fontWeight="bold">Private Subnet</text>
            <rect x="100" y="150" width="240" height="80" rx="8" fill="#e0f2fe" stroke="#0ea5e9" strokeWidth="2" /><text x="220" y="195" textAnchor="middle" fill="#0369a1" fontWeight="bold">Bastion Host / NAT Gateway</text>
            <rect x="460" y="150" width="240" height="120" rx="8" fill="#fefce8" stroke="#eab308" strokeWidth="2" /><text x="580" y="215" textAnchor="middle" fill="#a16207" fontWeight="bold">Web Servers (EC2)</text>
            <rect x="460" y="320" width="240" height="120" rx="8" fill="#fefce8" stroke="#eab308" strokeWidth="2" /><text x="580" y="385" textAnchor="middle" fill="#a16207" fontWeight="bold">App Servers (EC2)</text>
            <line x1="220" y1="230" x2="220" y2="400" stroke="#94a3b8" strokeWidth="2" markerEnd="url(#arrow-net)" /><text x="230" y="315" fill="#475569">Traffic</text>
            <line x1="390" y1="210" x2="460" y2="210" stroke="#94a3b8" strokeWidth="2" markerEnd="url(#arrow-net)" />
            <line x1="580" y1="270" x2="580" y2="320" stroke="#94a3b8" strokeWidth="2" markerEnd="url(#arrow-net)" />
            <text x="350" y="40" textAnchor="middle" fill="#475569" fontWeight="bold">Internet</text><line x1="350" y1="80" x2="220" y2="150" stroke="#94a3b8" strokeWidth="2" markerEnd="url(#arrow-net)" />
          </svg>
        )
      },
      serverless: {
        label: "Serverless Architecture",
        svg: (
          <svg width="800" height="500" viewBox="0 0 800 500" xmlns="http://www.w3.org/2000/svg">
            <defs><marker id="arrow-sls" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="#64748b"></path></marker></defs>
            <rect x="50" y="200" width="100" height="80" rx="8" fill="#f3f4f6" stroke="#4b5563" /><text x="100" y="245" textAnchor="middle" fontWeight="bold">Client</text>
            <rect x="200" y="200" width="120" height="80" rx="8" fill="#eff6ff" stroke="#3b82f6" /><text x="260" y="245" textAnchor="middle" fontWeight="bold">API Gateway</text>
            <rect x="370" y="100" width="150" height="70" rx="6" fill="#f5f3ff" stroke="#8b5cf6" /><text x="445" y="140" textAnchor="middle" fontWeight="bold">Lambda Function A</text>
            <rect x="370" y="310" width="150" height="70" rx="6" fill="#f5f3ff" stroke="#8b5cf6" /><text x="445" y="350" textAnchor="middle" fontWeight="bold">Lambda Function B</text>
            <rect x="600" y="50" width="150" height="70" rx="8" fill="#f0fdfa" stroke="#14b8a6" /><text x="675" y="90" textAnchor="middle" fontWeight="bold">DynamoDB</text>
            <rect x="600" y="200" width="150" height="70" rx="8" fill="#fdf2f8" stroke="#db2777" /><text x="675" y="240" textAnchor="middle" fontWeight="bold">S3 Bucket</text>
            <rect x="600" y="350" width="150" height="70" rx="8" fill="#fffbeb" stroke="#f59e0b" /><text x="675" y="390" textAnchor="middle" fontWeight="bold">SQS Queue</text>
            <line x1="150" y1="240" x2="200" y2="240" stroke="#94a3b8" strokeWidth="2" markerEnd="url(#arrow-sls)" />
            <line x1="320" y1="230" x2="370" y2="135" stroke="#94a3b8" strokeWidth="2" markerEnd="url(#arrow-sls)" />
            <line x1="320" y1="250" x2="370" y2="345" stroke="#94a3b8" strokeWidth="2" markerEnd="url(#arrow-sls)" />
            <line x1="520" y1="135" x2="600" y2="85" stroke="#94a3b8" strokeWidth="2" markerEnd="url(#arrow-sls)" />
            <line x1="520" y1="135" x2="600" y2="235" stroke="#94a3b8" strokeWidth="2" markerEnd="url(#arrow-sls)" />
            <line x1="520" y1="345" x2="600" y2="385" stroke="#94a3b8" strokeWidth="2" markerEnd="url(#arrow-sls)" />
          </svg>
        )
      },
    }
  },
  'cicd-patterns': {
    category: "CI/CD Patterns",
    items: {
      deployment: {
        label: "Deployment Pipeline",
        svg: (
            <svg width="800" height="600" viewBox="0 0 800 600" xmlns="http://www.w3.org/2000/svg">
                <defs><marker id="arrow-dep" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="#64748b"></path></marker></defs>
                <rect x="30" y="250" width="100" height="80" rx="8" fill="#f3f4f6" stroke="#4b5563" strokeWidth="2" /><text x="80" y="295" textAnchor="middle" fill="#1f2937" fontWeight="bold">Developer</text>
                <rect x="180" y="250" width="120" height="80" rx="8" fill="#ecfdf5" stroke="#16a34a" strokeWidth="2" /><text x="240" y="295" textAnchor="middle" fill="#14532d" fontWeight="bold">GitHub</text>
                <rect x="350" y="250" width="120" height="80" rx="8" fill="#eff6ff" stroke="#3b82f6" strokeWidth="2" /><text x="410" y="295" textAnchor="middle" fill="#1e40af" fontWeight="bold">CI/CD Pipeline</text>
                <rect x="520" y="100" width="220" height="150" rx="10" fill="#fafafa" stroke="#d4d4d8" strokeWidth="2" /><text x="630" y="120" textAnchor="middle" fill="#52525b" fontWeight="bold">Staging Env</text>
                <rect x="520" y="330" width="220" height="150" rx="10" fill="#fef2f2" stroke="#ef4444" strokeWidth="2" /><text x="630" y="350" textAnchor="middle" fill="#991b1b" fontWeight="bold">Production Env</text>
                <text x="560" y="160" fill="#52525b">Tests</text><text x="560" y="200" fill="#52525b">Deploy</text>
                <text x="560" y="390" fill="#991b1b">Health Check</text><text x="560" y="430" fill="#991b1b">Deploy</text>
                <line x1="130" y1="290" x2="180" y2="290" stroke="#94a3b8" strokeWidth="2" markerEnd="url(#arrow-dep)" /><text x="140" y="280" fill="#475569" fontSize="12">Push</text>
                <line x1="300" y1="290" x2="350" y2="290" stroke="#94a3b8" strokeWidth="2" markerEnd="url(#arrow-dep)" /><text x="305" y="280" fill="#475569" fontSize="12">Trigger</text>
                <path d="M470 280 C 500 240, 500 200, 520 175" stroke="#94a3b8" strokeWidth="2" fill="none" markerEnd="url(#arrow-dep)" /><text x="480" y="220" fill="#475569" fontSize="12">Deploy</text>
                <path d="M470 300 C 500 340, 500 380, 520 405" stroke="#94a3b8" strokeWidth="2" fill="none" markerEnd="url(#arrow-dep)" /><text x="480" y="360" fill="#475569" fontSize="12">Deploy</text>
            </svg>
        )
      },
    }
  }
};

type Diagram = {
    id: string;
    label: string;
    category: string;
    svg: React.ReactElement | string;
};
type DiagramKey = string;
type DiagramItems = Record<DiagramKey, { label: string; svg: React.ReactElement }>;

type DiagramViewerProps = {
    diagram: Diagram;
};

const DiagramViewer = ({ diagram }: DiagramViewerProps) => {
    const [scale, setScale] = useState(1);
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const [isPanning, setIsPanning] = useState(false);
    const [startPan, setStartPan] = useState({ x: 0, y: 0 });
    const containerRef = useRef<HTMLDivElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);

    const reset = useCallback(() => {
        if (!containerRef.current || !contentRef.current) return;

        const container = containerRef.current;
        let svgEl = contentRef.current.querySelector('svg');

        if (!svgEl) {
             if (contentRef.current.firstElementChild?.tagName.toLowerCase() === 'svg') {
                svgEl = contentRef.current.firstElementChild as SVGSVGElement;
            } else {
                setScale(1);
                setPosition({x:0,y:0});
                return;
            }
        }
        
        const { width: cw, height: ch } = container.getBoundingClientRect();
        const { width: iw, height: ih } = svgEl.viewBox?.baseVal || { width: 800, height: 600 };

        if (iw === 0 || ih === 0) return;

        const scaleX = cw / iw;
        const scaleY = ch / ih;
        const newScale = Math.min(scaleX, scaleY) * 0.9;
        
        setScale(newScale);

        const newX = (cw - iw * newScale) / 2;
        const newY = (ch - ih * newScale) / 2;
        setPosition({ x: newX, y: newY });

    }, [diagram]);

    useEffect(() => {
        const timer = setTimeout(() => reset(), 50);
        return () => clearTimeout(timer);
    }, [diagram, reset]);

    const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.9 : 1.1;
        setScale(prev => Math.max(0.1, Math.min(prev * factor, 5)));
    };

    const handleMouseDown = (e: PointerEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        setIsPanning(true);
        setStartPan({ x: e.clientX - position.x, y: e.clientY - position.y });
    };

    const handleMouseMove = (e: PointerEvent<HTMLDivElement>) => {
        if (!isPanning) return;
        e.preventDefault();
        setPosition({ x: e.clientX - startPan.x, y: e.clientY - startPan.y });
    };

    const handleMouseUp = (e: PointerEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsPanning(false);
    };

    const transformStyle = {
        transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
        transition: isPanning ? 'none' : 'transform 0.1s',
        transformOrigin: 'top left',
    };

    const svgContent = typeof diagram.svg === 'string'
        ? <img alt={diagram.label} style={{width:'100%',height:'100%',objectFit:'contain'}} src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(diagram.svg)} />
        : diagram.svg;

    return (
        <div className="flex-1 flex flex-col space-y-4 h-full">
            <div className="diagram-controls flex justify-between items-center gap-4">
                <div className='min-w-0'>
                    <h2 className="text-lg font-semibold md:text-2xl font-headline">{diagram.label}</h2>

                </div>
                <div className="flex items-center gap-4 flex-shrink-0">
                    <ZoomOut className="h-5 w-5 text-muted-foreground" />
                    <Slider
                        aria-label="Diagram zoom" value={[scale]}
                        onValueChange={(value) => setScale(value[0])}
                        min={0.1}
                        max={3}
                        step={0.1}
                        className="w-32"
                    />
                    <ZoomIn className="h-5 w-5 text-muted-foreground" />
                    <Button variant="outline" size="icon" aria-label="Reset diagram view" onClick={reset}><Maximize /></Button>
                </div>
            </div>

            <Card className="flex-1 overflow-hidden relative select-none">
                <CardContent
                    ref={containerRef}
                    className="w-full h-full p-0"
                    onWheel={handleWheel}
                >
                    <div className="absolute top-4 left-4 bg-background/80 backdrop-blur p-2 rounded-lg text-xs text-muted-foreground z-10 flex items-center gap-2">
                        <Move className="w-4 h-4" /> Drag or use arrow keys to pan
                    </div>
                    <div
                        className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
                        tabIndex={0} role="group" aria-label="Diagram canvas. Use arrow keys to pan."
                        onKeyDown={e => {
                            const movement: Record<string,[number,number]> = {ArrowUp:[0,-32],ArrowDown:[0,32],ArrowLeft:[-32,0],ArrowRight:[32,0]};
                            const delta = movement[e.key];
                            if (delta) { e.preventDefault(); setPosition(p => ({x:p.x+delta[0],y:p.y+delta[1]})); }
                        }}
                        onPointerDown={handleMouseDown}
                        onPointerMove={handleMouseMove}
                        onPointerUp={handleMouseUp}
                        onPointerCancel={handleMouseUp}
                    >
                      <div ref={contentRef} style={transformStyle} className="w-full h-full">
                        {svgContent}
                      </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

const DiagramSidebar = ({ onDiagramSelect, activeDiagramKey, userDiagrams, defaultDiagramsData, onAddDiagram }: { onDiagramSelect: (key: DiagramKey) => void, activeDiagramKey: DiagramKey, userDiagrams: Diagram[], defaultDiagramsData: typeof defaultDiagrams, onAddDiagram: (diagram: Diagram) => void }) => {
    const [isAddOpen, setAddOpen] = useState(false);
    const { toast } = useToast();

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        const form = e.currentTarget as HTMLFormElement;
        const formData = new FormData(form);
        const newName = formData.get('diagram-name') as string;
        const newCategory = formData.get('diagram-category') as string;
        const newSvg = formData.get('svg-code') as string;

        if (!newName || !newCategory || !newSvg) {
            toast({
                title: "Missing Fields",
                description: "Please fill out all fields to save the diagram.",
                variant: "destructive",
            });
            return;
        }

        const newDiagram: Diagram = {
            id: `user-${Date.now()}`,
            label: newName,
            category: newCategory,
            svg: newSvg,
        };

        onAddDiagram(newDiagram);
        
        form.reset();
        setAddOpen(false);


    };

    return (
        <Card className="flex-col h-full">
            <CardContent className="p-2 h-full flex flex-col">
                <ScrollArea className="flex-1">
                    <div className="p-2 space-y-6">
                        <Sheet open={isAddOpen} onOpenChange={setAddOpen}>
                            <SheetTrigger asChild>
                                <Button className="w-full">
                                    <Plus className="mr-2 h-4 w-4" />
                                    New Diagram
                                </Button>
                            </SheetTrigger>
                             <SheetContent>
                                <SheetHeader>
                                    <SheetTitle>Add a New Diagram</SheetTitle>
                                    <SheetDescription>
                                        Add a custom SVG diagram to your personal library.
                                    </SheetDescription>
                                </SheetHeader>
                                <form id="add-diagram-form" onSubmit={handleSave}>
                                <div className="space-y-4 py-4">
                                     <div className="space-y-2">
                                        <Label htmlFor="diagram-name">Diagram Name</Label>
                                        <Input id="diagram-name" name="diagram-name" placeholder="e.g., My Awesome System" required />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="diagram-category">Category</Label>
                                        <Select name="diagram-category" defaultValue="custom">
                                            <SelectTrigger id="diagram-category">
                                                <SelectValue placeholder="Select a category" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="custom">My Diagrams</SelectItem>
                                                {Object.values(defaultDiagramsData).map(cat => (
                                                    <SelectItem key={cat.category} value={cat.category}>{cat.category}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="svg-code">SVG Code</Label>
                                        <Textarea id="svg-code" name="svg-code" placeholder="<svg>...</svg>" rows={10} required />
                                    </div>
                                </div>
                                <SheetFooter>
                                    <Button icon={X} type="button" variant="secondary" onClick={() => setAddOpen(false)}>Cancel</Button>
                                    <Button icon={Save} type="submit">Save Diagram</Button>
                                </SheetFooter>
                                </form>
                            </SheetContent>
                        </Sheet>
                        {userDiagrams.length > 0 && (
                            <div>
                                <h3 className="px-2 mb-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">My Diagrams</h3>
                                <div className="space-y-1">
                                    {userDiagrams.map(diag => (
                                        <Button icon={Network}
                                            key={diag.id}
                                            variant={diag.id === activeDiagramKey ? 'secondary' : 'ghost'}
                                            className="w-full justify-start"
                                            onClick={() => onDiagramSelect(diag.id)}
                                        >
                                            {diag.label}
                                        </Button>
                                    ))}
                                </div>
                            </div>
                        )}
                        {Object.values(defaultDiagramsData).map((category) => (
                            <div key={category.category}>
                                <h3 className="px-2 mb-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{category.category}</h3>
                                <div className="space-y-1">
                                    {Object.entries(category.items).map(([key, { label }]) => (
                                        <Button icon={Network}
                                            key={key}
                                            variant={key === activeDiagramKey ? 'secondary' : 'ghost'}
                                            className="w-full justify-start"
                                            onClick={() => onDiagramSelect(key as DiagramKey)}
                                        >
                                            {label}
                                        </Button>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </ScrollArea>
            </CardContent>
        </Card>
    );
};

export default function DiagramsPage() {
    const [activeDiagramKey, setActiveDiagramKey] = useState<DiagramKey>('microservices');
    const [isSidebarOpen, setSidebarOpen] = useState(true);
    const [userDiagrams, setUserDiagrams] = useState<Diagram[]>([]);
    const version = useRef(-1);
    const {toast} = useToast();
    useEffect(() => {fetch('/api/study?page=diagrams').then(r => {if(!r.ok)throw new Error('Could not load diagrams');return r.json()}).then(data => {const saved=data.materials.find((m:{id:string})=>m.id==='tool-state-diagrams');if(saved){version.current=saved.version;setUserDiagrams(JSON.parse(saved.content));}}).catch(error=>toast({title:'Could not load diagrams',description:String(error),variant:'destructive'}));},[]);
    
    const findDiagramByKey = (key: DiagramKey): Diagram | null => {
        const userDiag = userDiagrams.find(d => d.id === key);
        if (userDiag) return userDiag;

        for (const category of Object.values(defaultDiagrams)) {
            if (key in category.items) {
                const item = (category.items as DiagramItems)[key];
                return { ...item, id: key, category: category.category };
            }
        }
        return null;
    }

    const activeDiagram = findDiagramByKey(activeDiagramKey);
    
    const handleAddDiagram = async (newDiagram: Diagram) => {
        const updated=[...userDiagrams,newDiagram];
        try {const response=await fetch('/api/study',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'tool-state',key:'diagrams',version:version.current,content:JSON.stringify(updated)})});const result=await response.json();if(!response.ok)throw new Error(result.error);version.current=result.version;setUserDiagrams(updated);setActiveDiagramKey(newDiagram.id);}catch(error){toast({title:'Save failed',description:String(error),variant:'destructive'});}
    }

    return (
        <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 h-[calc(100dvh-10rem)] relative">
            <div className={cn(
                "hidden md:block transition-all duration-300",
                isSidebarOpen ? "w-[280px]" : "w-0 opacity-0"
            )}>
                 <DiagramSidebar 
                    onDiagramSelect={setActiveDiagramKey} 
                    activeDiagramKey={activeDiagramKey} 
                    userDiagrams={userDiagrams} 
                    defaultDiagramsData={defaultDiagrams}
                    onAddDiagram={handleAddDiagram} 
                 />
            </div>

            <Dialog>
                 <DialogTrigger asChild>
                    <Button variant="outline" size="icon" aria-label="Choose diagram" className="md:hidden absolute top-0 left-0 z-10">
                        <PanelLeft />
                    </Button>
                 </DialogTrigger>
                 <DialogContentNonSheet className="p-0 w-[280px] h-full max-h-screen">
                    <DialogHeader>
                      <DialogTitle className="sr-only">Diagrams</DialogTitle>
                    </DialogHeader>
                    <DiagramSidebar 
                        onDiagramSelect={(key) => { setActiveDiagramKey(key);}} 
                        activeDiagramKey={activeDiagramKey} 
                        userDiagrams={userDiagrams} 
                        defaultDiagramsData={defaultDiagrams}
                        onAddDiagram={handleAddDiagram}
                    />
                 </DialogContentNonSheet>
            </Dialog>
            
            <Button
                variant="ghost"
                size="icon"
                className="absolute left-0 top-1/2 z-10 hidden -translate-y-1/2 rounded-full border bg-background hover:bg-muted md:flex"
                style={{ marginLeft: isSidebarOpen ? '280px' : '0px', transition: 'margin-left 0.3s' }}
                aria-label={isSidebarOpen ? "Collapse diagram list" : "Expand diagram list"} aria-expanded={isSidebarOpen} onClick={() => setSidebarOpen(!isSidebarOpen)}
            >
                <PanelLeft className={cn("h-5 w-5 transition-transform", isSidebarOpen && "rotate-180")} />
            </Button>
            
            <div className="flex flex-col h-full">
                {activeDiagram ? (
                    <DiagramViewer diagram={activeDiagram} />
                ) : (
                    <div className="flex items-center justify-center h-full">
                        <p className="text-muted-foreground">Select a diagram to view.</p>
                    </div>
                )}
            </div>
        </div>
    );
}

    