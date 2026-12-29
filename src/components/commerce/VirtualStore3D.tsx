import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { formatPaise } from '../../utils/commercePricing';
import type { CommerceProduct, CommerceStore, StoreShelf } from '../../types/commerce';
import { normalizedProductDimensions, resolveProductVisualFamily } from '../../services/productVisuals';

interface VirtualStore3DProps {
  store: CommerceStore;
  products: CommerceProduct[];
  activeShelfIndex: number;
  selectedProductId: string | null;
  onSelectShelf: (index: number) => void;
  onSelectProduct: (product: CommerceProduct) => void;
  onWebGLUnavailable: () => void;
  isBengali?: boolean;
}

const SHELF_SPACING_X = 3.4;

/** Generates a crisp procedural packaging label texture for realistic 3D products. */
function makeProductTexture(product: CommerceProduct): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = product.primaryColor || '#0284C7';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle vertical sheen gradient
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, 'rgba(255,255,255,0.22)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Accent header band
  ctx.fillStyle = product.accentColor || '#38BDF8';
  ctx.fillRect(0, 0, 256, 44);

  // Brand tag
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText((product.brand || 'MYJPG').slice(0, 18), 128, 29);

  // White label panel
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.roundRect(18, 66, 220, 128, 16);
  ctx.fill();

  // Product title wrapped to 2 lines
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 21px sans-serif';
  const words = product.name.split(' ');
  const line1 = words.slice(0, 2).join(' ').slice(0, 16);
  const line2 = words.slice(2).join(' ').slice(0, 16);
  ctx.fillText(line1, 128, 108);
  if (line2) ctx.fillText(line2, 128, 134);

  // Weight pill
  ctx.fillStyle = '#475569';
  ctx.font = '600 16px sans-serif';
  ctx.fillText(product.weightOrUnit, 128, 170);

  // Price badge
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(54, 206, 148, 36, 18);
  ctx.fill();
  ctx.fillStyle = '#38BDF8';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(formatPaise(product.pricePaise), 128, 231);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Generates a shelf header sign texture. */
function makeShelfHeaderTexture(shelf: StoreShelf, isBengali: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#071525';
  ctx.fillRect(0, 0, 512, 96);

  ctx.fillStyle = shelf.color || '#0284C7';
  ctx.fillRect(0, 0, 512, 12);
  ctx.fillRect(0, 88, 512, 8);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(isBengali ? shelf.labelBn : shelf.label, 256, 52);

  ctx.fillStyle = '#7DD3FC';
  ctx.font = '600 18px sans-serif';
  ctx.fillText(isBengali ? shelf.label : shelf.labelBn, 256, 78);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const VirtualStore3D: React.FC<VirtualStore3DProps> = ({
  store,
  products,
  activeShelfIndex,
  selectedProductId,
  onSelectShelf,
  onSelectProduct,
  onWebGLUnavailable,
  isBengali = false,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [contextLost, setContextLost] = useState(false);
  const requestFrameRef = useRef<(() => void) | null>(null);

  const targetXRef = useRef(activeShelfIndex * SHELF_SPACING_X);
  const selectedIdRef = useRef<string | null>(selectedProductId);
  const shelfIndexRef = useRef(activeShelfIndex);
  const tiltYRef = useRef(0);
  const zoomZRef = useRef(store.environmentType === 'bakery' ? 4.4 : 4.9);

  useEffect(() => {
    targetXRef.current = activeShelfIndex * SHELF_SPACING_X;
    shelfIndexRef.current = activeShelfIndex;
    requestFrameRef.current?.();
  }, [activeShelfIndex]);

  useEffect(() => {
    selectedIdRef.current = selectedProductId;
    requestFrameRef.current?.();
  }, [selectedProductId]);

  useEffect(() => {
    if (!contextLost) requestFrameRef.current?.();
  }, [contextLost]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isBakery = store.environmentType === 'bakery';
    const isStationery = store.environmentType === 'stationery';
    const isRestaurant = store.environmentType === 'restaurant';
    const shelves = store.shelves.length > 0
      ? [...store.shelves].sort((a, b) => a.order - b.order)
      : [{ id: 'default', storeId: store.id, label: store.category, labelBn: store.category, order: 0, color: '#0284C7' }];

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
    } catch {
      onWebGLUnavailable();
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(container.clientWidth || 360, container.clientHeight || 420);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const sceneColor = isBakery || isRestaurant ? '#EEE5D7' : isStationery ? '#E9E6DA' : '#F0EEE7';
    scene.background = new THREE.Color(sceneColor);
    scene.fog = new THREE.Fog(sceneColor, 10, 26);

    const camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || 360) / (container.clientHeight || 420),
      0.1,
      50
    );
    camera.position.set(activeShelfIndex * SHELF_SPACING_X, isBakery ? 1.75 : isRestaurant ? 1.55 : 1.9, zoomZRef.current);

    // Lighting tailored to store template
    const ambient = new THREE.AmbientLight(isBakery ? '#FFF3E0' : isStationery ? '#EDE9FE' : isRestaurant ? '#FDEBD0' : '#E0F2FE', 0.85);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight('#FFFFFF', 1.35);
    keyLight.position.set(3, 6, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const warmFill = new THREE.DirectionalLight(isBakery || isRestaurant ? '#FDBA74' : isStationery ? '#A78BFA' : '#38BDF8', 0.45);
    warmFill.position.set(-4, 3, 2);
    scene.add(warmFill);

    // Floor & Back wall spanning all shelves
    const totalWidth = Math.max(10, shelves.length * SHELF_SPACING_X + 6);
    const floorCenterX = ((shelves.length - 1) * SHELF_SPACING_X) / 2;

    const floorMat = new THREE.MeshStandardMaterial({
      color: isBakery || isRestaurant ? '#D8C7AE' : '#DEDCCF',
      roughness: 0.82,
      metalness: 0.02,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(totalWidth, 12), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(floorCenterX, 0, 1.5);
    floor.receiveShadow = true;
    scene.add(floor);

    const backWallMat = new THREE.MeshStandardMaterial({
      color: isBakery || isRestaurant ? '#F4ECDD' : '#F6F4EE',
      roughness: 0.9,
    });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(totalWidth, 5.5), backWallMat);
    backWall.position.set(floorCenterX, 2.75, -1.2);
    scene.add(backWall);

    // Track disposable textures/geometries/materials
    const disposables: Array<{ dispose: () => void }> = [floorMat, backWallMat, floor.geometry, backWall.geometry];
    const interactiveMeshes: THREE.Object3D[] = [];
    const productGroups = new Map<string, { group: THREE.Group; baseY: number }>();

    // Highlight ring under selected product
    const highlightGeo = new THREE.RingGeometry(0.28, 0.34, 32);
    const highlightMat = new THREE.MeshBasicMaterial({
      color: '#38BDF8',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const highlightRing = new THREE.Mesh(highlightGeo, highlightMat);
    highlightRing.rotation.x = -Math.PI / 2;
    highlightRing.visible = false;
    scene.add(highlightRing);
    disposables.push(highlightGeo, highlightMat);

    // Shared shelf materials
    const rackFrameMat = new THREE.MeshStandardMaterial({
      color: isBakery || isRestaurant ? '#9B7655' : isStationery ? '#66736B' : '#6F786F',
      roughness: 0.62,
      metalness: 0.18,
    });
    const shelfBoardMat = new THREE.MeshStandardMaterial({
      color: isBakery || isRestaurant ? '#E8D5BB' : '#C9D0C8',
      roughness: 0.52,
      metalness: 0.06,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#E0F2FE',
      transparent: true,
      opacity: 0.22,
      roughness: 0.08,
      metalness: 0.1,
      transmission: 0,
      depthWrite: false,
    });
    disposables.push(rackFrameMat, shelfBoardMat, glassMat);

    // Build each shelf bay
    shelves.forEach((shelf, sIdx) => {
      const bayX = sIdx * SHELF_SPACING_X;
      const bayGroup = new THREE.Group();
      bayGroup.position.set(bayX, 0, 0);

      const levelYs = isBakery ? [0.55, 1.15, 1.75] : isRestaurant ? [1.08, 1.5, 1.92] : [0.55, 1.35, 2.15];
      if (isRestaurant) {
        // Café stations use an open service counter, not a grocery rack.
        const counterGeo = new RoundedBoxGeometry(2.72, 0.72, 0.92, 3, 0.08);
        const counter = new THREE.Mesh(counterGeo, rackFrameMat);
        counter.position.set(0, 0.42, -0.32);
        counter.castShadow = true;
        counter.receiveShadow = true;
        bayGroup.add(counter);
        disposables.push(counterGeo);
        const counterTopGeo = new THREE.BoxGeometry(2.8, 0.08, 1.0);
        const counterTop = new THREE.Mesh(counterTopGeo, shelfBoardMat);
        counterTop.position.set(0, 0.82, -0.3);
        bayGroup.add(counterTop);
        disposables.push(counterTopGeo);
        for (const x of [-0.85, 0, 0.85]) {
          const pendant = new THREE.PointLight('#FFD6A5', 5, 2.4);
          pendant.position.set(x, 2.25, 0.1);
          bayGroup.add(pendant);
        }
      } else {
        // Upright pillars and horizontal retail shelves for grocery/stationery.
        const pillarHeight = isBakery ? 2.1 : 2.9;
        const pillarGeo = new THREE.BoxGeometry(0.12, pillarHeight, 0.9);
        const leftPillar = new THREE.Mesh(pillarGeo, rackFrameMat);
        leftPillar.position.set(-1.35, pillarHeight / 2, -0.35);
        const rightPillar = new THREE.Mesh(pillarGeo, rackFrameMat);
        rightPillar.position.set(1.35, pillarHeight / 2, -0.35);
        bayGroup.add(leftPillar, rightPillar);
        disposables.push(pillarGeo);
        const boardGeo = new THREE.BoxGeometry(2.68, 0.07, 0.85);
        disposables.push(boardGeo);
        levelYs.forEach((y) => {
          const board = new THREE.Mesh(boardGeo, shelfBoardMat);
          board.position.set(0, y, -0.32);
          board.receiveShadow = true;
          board.castShadow = true;
          bayGroup.add(board);
          const stripGeo = new THREE.BoxGeometry(2.64, 0.025, 0.02);
          const stripMat = new THREE.MeshBasicMaterial({ color: isBakery ? '#FCD34D' : shelf.color || '#38BDF8' });
          const strip = new THREE.Mesh(stripGeo, stripMat);
          strip.position.set(0, y - 0.015, 0.11);
          bayGroup.add(strip);
          disposables.push(stripGeo, stripMat);
        });
      }

      // Bakery transparent glass display front (raycasting ignores this mesh so products remain selectable!)
      if (isBakery) {
        const baseCounterGeo = new THREE.BoxGeometry(2.74, 0.54, 0.92);
        const baseCounter = new THREE.Mesh(baseCounterGeo, rackFrameMat);
        baseCounter.position.set(0, 0.27, -0.32);
        bayGroup.add(baseCounter);

        const glassGeo = new THREE.BoxGeometry(2.7, 1.55, 0.025);
        const glassTop = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.025, 0.95), glassMat);
        glassTop.position.set(0, 2.08, -0.30);
        const sideGeo = new THREE.BoxGeometry(0.025, 1.55, 0.95);
        const leftGlass = new THREE.Mesh(sideGeo, glassMat);
        leftGlass.position.set(-1.34, 1.30, -0.30);
        const rightGlass = leftGlass.clone();
        rightGlass.position.x = 1.34;
        bayGroup.add(glassTop, leftGlass, rightGlass);
        disposables.push(glassTop.geometry, sideGeo);
        const caseLight = new THREE.PointLight('#FFD69E', 12, 3);
        caseLight.position.set(0, 2.02, 0.02);
        bayGroup.add(caseLight);
        const glassFront = new THREE.Mesh(glassGeo, glassMat);
        glassFront.position.set(0, 1.30, 0.18);
        glassFront.raycast = () => {}; // Allow clicks to pass straight through glass to cakes/pastries
        bayGroup.add(glassFront);
        disposables.push(baseCounterGeo, glassGeo);
      }

      // Shelf header sign
      const headerTex = makeShelfHeaderTexture(shelf, isBengali);
      const headerGeo = new THREE.BoxGeometry(2.3, 0.44, 0.08);
      const headerMat = new THREE.MeshStandardMaterial({ map: headerTex, roughness: 0.4 });
      const headerMesh = new THREE.Mesh(headerGeo, headerMat);
      headerMesh.position.set(0, isBakery ? 2.28 : 2.96, -0.2);
      bayGroup.add(headerMesh);
      disposables.push(headerTex, headerGeo, headerMat);

      // Place products assigned to this shelf
      // Keep the interactive scene bounded on mid-range phones. Accessible DOM
      // shelf labels and catalogue pagination expose the remaining products.
      const shelfProducts = products.filter(product => product.shelfId === shelf.id)
        .sort((a, b) => a.shelfSlot - b.shelfSlot).slice(0, 12);
      shelfProducts.forEach((product, pIdx) => {
        const levelIdx = Math.min(2, Math.max(0, product.shelfLevel ?? 1));
        const countOnLevel = shelfProducts.filter((sp) => (sp.shelfLevel ?? 1) === levelIdx).length || 1;
        const idxOnLevel = shelfProducts.slice(0, pIdx).filter((sp) => (sp.shelfLevel ?? 1) === levelIdx).length;
        const spacing = countOnLevel > 1 ? Math.min(0.85, 1.9 / (countOnLevel - 1)) : 0;
        const posX = countOnLevel === 1 ? 0 : (idxOnLevel - (countOnLevel - 1) / 2) * spacing;
        const shelfTopY = levelYs[levelIdx] + 0.035;

        const pGroup = new THREE.Group();
        const family = resolveProductVisualFamily(product);
        const dimensions = normalizedProductDimensions(product, family);
        const plated = ['cake', 'pastry', 'bread', 'sandwich', 'burger', 'plate_meal', 'bowl_meal'].includes(family);
        const proceduralShape = plated || ['fruit', 'vegetable', 'coffee_cup', 'drinking_glass'].includes(family);
        const tex = proceduralShape ? null : makeProductTexture(product);
        const bodyMat = new THREE.MeshStandardMaterial({
          map: tex,
          color: product.available && product.stock > 0 ? (tex ? '#FFFFFF' : product.primaryColor || '#D7C8AA') : '#767676',
          roughness: ['bottle', 'oil_bottle', 'drinking_glass'].includes(family) ? 0.24 : 0.58,
          metalness: family === 'can' ? 0.38 : 0.03,
          transparent: family === 'transparent_pulse_bag' || family === 'drinking_glass',
          opacity: family === 'transparent_pulse_bag' ? 0.88 : 1,
        });
        if (tex) disposables.push(tex);
        disposables.push(bodyMat);

        let geom: THREE.BufferGeometry;
        let meshHeight = 0.5;
        let width = 0.4;
        let depth = 0.26;
        if (family === 'pen' || family === 'pencil') {
          meshHeight = 0.68; width = 0.075; depth = 0.075;
          geom = new THREE.CylinderGeometry(family === 'pencil' ? 0.034 : 0.04, 0.04, meshHeight, family === 'pencil' ? 6 : 12);
        } else if (family === 'ruler') {
          meshHeight = 0.58; width = 0.1; depth = 0.035;
          geom = new RoundedBoxGeometry(width, meshHeight, depth, 2, 0.01);
        } else if (family === 'notebook' || family === 'spiral_notebook' || family === 'pencil_case') {
          meshHeight = family === 'pencil_case' ? 0.22 : 0.58; width = family === 'pencil_case' ? 0.52 : 0.42; depth = 0.1;
          geom = new RoundedBoxGeometry(width, meshHeight, depth, 2, 0.025);
        } else if (family === 'fruit' || family === 'vegetable') {
          meshHeight = 0.35; width = 0.34; depth = 0.31;
          geom = family === 'fruit' ? new THREE.SphereGeometry(0.19, 18, 14) : new THREE.CapsuleGeometry(0.12, 0.22, 4, 10);
        } else if (family === 'bottle' || family === 'oil_bottle' || family === 'cleaning_bottle') {
          meshHeight = family === 'oil_bottle' ? 0.69 : 0.62; width = family === 'oil_bottle' ? 0.32 : 0.24; depth = width * 0.85;
          geom = family === 'oil_bottle'
            ? new THREE.CylinderGeometry(0.16, 0.19, meshHeight, 20)
            : new THREE.CylinderGeometry(0.13, 0.16, meshHeight, 20);
        } else if (family === 'jar' || family === 'can') {
          meshHeight = family === 'can' ? 0.4 : 0.42; width = 0.31; depth = 0.31;
          geom = new THREE.CylinderGeometry(0.15, 0.16, meshHeight, 24);
        } else if (family === 'coffee_cup' || family === 'drinking_glass') {
          meshHeight = 0.34; width = 0.32; depth = 0.32;
          geom = new THREE.CylinderGeometry(family === 'coffee_cup' ? 0.15 : 0.12, 0.17, meshHeight, 20);
        } else if (family === 'cake' || family === 'plate_meal' || family === 'bowl_meal') {
          meshHeight = family === 'cake' ? 0.34 : 0.2; width = 0.6; depth = 0.52;
          geom = family === 'bowl_meal' ? new THREE.SphereGeometry(0.29, 20, 12, 0, Math.PI * 2, 0.15, Math.PI * 0.45)
            : new THREE.CylinderGeometry(0.3, 0.32, meshHeight, 28);
        } else if (family === 'pastry' || family === 'bread') {
          meshHeight = family === 'bread' ? 0.3 : 0.25; width = family === 'bread' ? 0.55 : 0.37; depth = 0.31;
          geom = new RoundedBoxGeometry(width, meshHeight, depth, 3, family === 'bread' ? 0.13 : 0.07);
        } else if (family === 'sandwich' || family === 'burger') {
          meshHeight = 0.35; width = family === 'burger' ? 0.38 : 0.52; depth = family === 'burger' ? 0.34 : 0.3;
          geom = new RoundedBoxGeometry(width, meshHeight, depth, 3, 0.12);
        } else if (family === 'soap_bar' || family === 'chocolate_bar' || family === 'eraser') {
          meshHeight = family === 'eraser' ? 0.16 : 0.23; width = family === 'chocolate_bar' ? 0.32 : 0.38; depth = 0.2;
          geom = new RoundedBoxGeometry(width, meshHeight, depth, 3, 0.04);
        } else if (family === 'spice_sachet' || family === 'standup_pouch' || family === 'transparent_pulse_bag' || family === 'flexible_bag' || family === 'snack_bag' || family === 'milk_carton' || family === 'carton' || family === 'generic_pack' || family === 'electronics_accessory' || family === 'geometry_box' || family === 'calculator' || family === 'sharpener' || family === 'toothpaste_tube') {
          const largeBag = family === 'flexible_bag' && /5\s?kg/i.test(product.weightOrUnit);
          meshHeight = family === 'spice_sachet' ? 0.37 : largeBag ? 0.67 : 0.52;
          width = family === 'spice_sachet' ? 0.27 : largeBag ? 0.54 : 0.4;
          depth = family === 'milk_carton' || family === 'carton' ? 0.26 : 0.2;
          geom = new RoundedBoxGeometry(width, meshHeight, depth, 3, family === 'spice_sachet' ? 0.025 : 0.055);
        } else if (family === 'food_tray') {
          meshHeight = 0.24; width = 0.55; depth = 0.38;
          geom = new RoundedBoxGeometry(width, meshHeight, depth, 3, 0.05);
        } else {
          meshHeight = dimensions.height; width = dimensions.width; depth = dimensions.depth;
          geom = new RoundedBoxGeometry(width, meshHeight, depth, 2, 0.035);
        }
        disposables.push(geom);

        const mesh = new THREE.Mesh(geom, bodyMat);
        mesh.castShadow = true;
        mesh.userData = { product };
        pGroup.add(mesh);

        // Lightweight shape cues distinguish individual product families without a
        // bundled third-party asset library or a separate scene per product.
        if (family === 'pen') {
          const capGeo = new THREE.CylinderGeometry(0.043, 0.04, 0.1, 12);
          const capMat = new THREE.MeshStandardMaterial({ color: product.accentColor, roughness: 0.32 });
          const cap = new THREE.Mesh(capGeo, capMat); cap.position.y = meshHeight / 2 - 0.045; pGroup.add(cap);
          disposables.push(capGeo, capMat);
        } else if (family === 'pencil') {
          const tipGeo = new THREE.ConeGeometry(0.04, 0.1, 6);
          const tipMat = new THREE.MeshStandardMaterial({ color: '#D9B98B', roughness: 0.82 });
          const leadGeo = new THREE.ConeGeometry(0.012, 0.035, 5);
          const leadMat = new THREE.MeshStandardMaterial({ color: '#333333' });
          const tip = new THREE.Mesh(tipGeo, tipMat); tip.rotation.z = Math.PI; tip.position.y = -meshHeight / 2 - 0.045;
          const lead = new THREE.Mesh(leadGeo, leadMat); lead.rotation.z = Math.PI; lead.position.y = -meshHeight / 2 - 0.105;
          pGroup.add(tip, lead); disposables.push(tipGeo, tipMat, leadGeo, leadMat);
        } else if (family === 'notebook' || family === 'spiral_notebook') {
          const pagesGeo = new THREE.BoxGeometry(width * 0.92, meshHeight * 0.92, 0.035);
          const pagesMat = new THREE.MeshStandardMaterial({ color: '#F9F6ED', roughness: 0.9 });
          const pages = new THREE.Mesh(pagesGeo, pagesMat); pages.position.z = depth / 2 + 0.017; pGroup.add(pages);
          disposables.push(pagesGeo, pagesMat);
        } else if (family === 'coffee_cup') {
          const handleGeo = new THREE.TorusGeometry(0.105, 0.025, 8, 16, Math.PI * 1.65);
          const handle = new THREE.Mesh(handleGeo, bodyMat); handle.position.set(width * 0.48, 0, 0); handle.rotation.z = -Math.PI / 2; pGroup.add(handle);
          disposables.push(handleGeo);
        } else if (family === 'cake') {
          const topGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.05, 24);
          const topMat = new THREE.MeshStandardMaterial({ color: product.accentColor || '#FCE7D5', roughness: 0.5 });
          const top = new THREE.Mesh(topGeo, topMat); top.position.y = meshHeight / 2 + 0.025; pGroup.add(top);
          const plateGeo = new THREE.CylinderGeometry(0.38, 0.4, 0.025, 28);
          const plateMat = new THREE.MeshStandardMaterial({ color: '#F5F0E6', roughness: 0.34 });
          const plate = new THREE.Mesh(plateGeo, plateMat); plate.position.y = -meshHeight / 2; pGroup.add(plate);
          disposables.push(topGeo, topMat, plateGeo, plateMat);
        } else if (family === 'plate_meal' || family === 'bowl_meal' || family === 'burger' || family === 'sandwich') {
          const accentGeo = family === 'burger' || family === 'sandwich'
            ? new THREE.BoxGeometry(width * 0.82, 0.045, depth * 0.78)
            : new THREE.CylinderGeometry(width * 0.35, width * 0.34, 0.09, 20);
          const accentMat = new THREE.MeshStandardMaterial({ color: product.accentColor || '#7C9B52', roughness: 0.76 });
          const accent = new THREE.Mesh(accentGeo, accentMat); accent.position.y = family === 'burger' || family === 'sandwich' ? 0.015 : meshHeight / 2 + 0.045; pGroup.add(accent);
          disposables.push(accentGeo, accentMat);
        }

        // Add bottle cap or cake cherry/topper accent for realism
        if (family === 'bottle' || family === 'oil_bottle' || family === 'cleaning_bottle') {
          const capGeo = new THREE.CylinderGeometry(0.075, 0.09, 0.09, 16);
          const capMat = new THREE.MeshStandardMaterial({ color: product.accentColor || '#EF4444', roughness: 0.3 });
          const cap = new THREE.Mesh(capGeo, capMat);
          cap.position.y = meshHeight / 2 + 0.04;
          pGroup.add(cap);
          disposables.push(capGeo, capMat);
        }

        const baseY = shelfTopY + meshHeight / 2;
        pGroup.position.set(posX, baseY, -0.25);
        bayGroup.add(pGroup);
        interactiveMeshes.push(mesh);
        productGroups.set(product.id, { group: pGroup, baseY });
      });

      scene.add(bayGroup);
    });

    // Pointer / Touch swipe & raycast selection
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDown = false;
    let startX = 0;
    let startY = 0;
    let movedDist = 0;

    const onPointerDown = (e: PointerEvent) => {
      pointerDown = true;
      startX = e.clientX;
      startY = e.clientY;
      movedDist = 0;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!pointerDown) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      movedDist = Math.max(movedDist, Math.hypot(dx, dy));
      tiltYRef.current = THREE.MathUtils.clamp(-dy * 0.0025, -0.25, 0.25);
      requestFrameRef.current?.();
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!pointerDown) return;
      pointerDown = false;
      const dx = e.clientX - startX;
      tiltYRef.current = 0;

      if (movedDist > 42 && Math.abs(dx) > 40) {
        const nextIdx = dx < 0
          ? Math.min(shelves.length - 1, shelfIndexRef.current + 1)
          : Math.max(0, shelfIndexRef.current - 1);
        if (nextIdx !== shelfIndexRef.current) onSelectShelf(nextIdx);
        return;
      }

      // Tap / Click -> Raycast product
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      if (hits.length > 0) {
        const prod = hits[0].object.userData?.product as CommerceProduct | undefined;
        if (prod) onSelectProduct(prod);
      }
    };
    const onWheel = (e: WheelEvent) => {
      zoomZRef.current = THREE.MathUtils.clamp(zoomZRef.current + e.deltaY * 0.002, 3.2, 6.4);
      requestFrameRef.current?.();
    };

    const canvasEl = renderer.domElement;
    canvasEl.addEventListener('pointerdown', onPointerDown);
    canvasEl.addEventListener('pointermove', onPointerMove);
    canvasEl.addEventListener('pointerup', onPointerUp);
    canvasEl.addEventListener('pointercancel', onPointerUp);
    canvasEl.addEventListener('wheel', onWheel, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestFrameRef.current?.();
    };
    window.addEventListener('resize', onResize);

    // Demand-based render loop: keep frames while camera movement is settling,
    // then pause the renderer until an interaction or resize requests another.
    let animId = 0;
    let disposed = false;
    const scheduleFrame = () => {
      if (disposed || document.hidden || animId) return;
      animId = requestAnimationFrame(animate);
    };
    requestFrameRef.current = scheduleFrame;
    const animate = () => {
      animId = 0;
      const lerp = prefersReducedMotion ? 1 : 0.12;
      const beforeX = camera.position.x;
      const beforeZ = camera.position.z;
      const beforeY = camera.position.y;
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetXRef.current, lerp);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, zoomZRef.current, lerp);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, (isBakery ? 1.75 : 1.9) + tiltYRef.current, lerp);
      camera.lookAt(camera.position.x, isBakery ? 1.2 : 1.45, -0.3);

      // Gentle highlight ring & float on selected product
      const selId = selectedIdRef.current;
      let foundSelected = false;
      productGroups.forEach(({ group, baseY }, pid) => {
        if (pid === selId) {
          foundSelected = true;
          group.position.y = baseY + 0.06;
          group.rotation.y = 0.08;
          const worldPos = new THREE.Vector3();
          group.getWorldPosition(worldPos);
          highlightRing.position.set(worldPos.x, baseY - 0.16, worldPos.z);
          highlightRing.visible = true;
        } else {
          group.position.y = THREE.MathUtils.lerp(group.position.y, baseY, 0.15);
          group.rotation.y = THREE.MathUtils.lerp(group.rotation.y, 0, 0.15);
        }
      });
      if (!foundSelected) highlightRing.visible = false;

      renderer.render(scene, camera);
      if (Math.abs(camera.position.x - targetXRef.current) > 0.008 ||
        Math.abs(camera.position.z - zoomZRef.current) > 0.008 ||
        Math.abs(camera.position.y - ((isBakery ? 1.75 : 1.9) + tiltYRef.current)) > 0.008 ||
        Math.abs(beforeX - camera.position.x) > 0.008 || Math.abs(beforeZ - camera.position.z) > 0.008 ||
        Math.abs(beforeY - camera.position.y) > 0.008) scheduleFrame();
    };
    const onVisibility = () => {
      if (document.hidden && animId) { cancelAnimationFrame(animId); animId = 0; }
      else scheduleFrame();
    };
    document.addEventListener('visibilitychange', onVisibility);
    scheduleFrame();

    return () => {
      disposed = true;
      cancelAnimationFrame(animId);
      if (requestFrameRef.current === scheduleFrame) requestFrameRef.current = null;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', onResize);
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      canvasEl.removeEventListener('pointermove', onPointerMove);
      canvasEl.removeEventListener('pointerup', onPointerUp);
      canvasEl.removeEventListener('pointercancel', onPointerUp);
      canvasEl.removeEventListener('wheel', onWheel);
      canvasEl.removeEventListener('webglcontextlost', handleContextLost);
      canvasEl.removeEventListener('webglcontextrestored', handleContextRestored);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [store, products, isBengali, onSelectProduct, onSelectShelf, onWebGLUnavailable]);

  if (contextLost) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#081728] p-6 text-center text-white">
        <p className="text-sm font-semibold">3D display paused due to low graphics memory.</p>
        <button
          type="button"
          onClick={onWebGLUnavailable}
          className="mt-3 min-h-11 rounded-xl bg-sky-600 px-4 text-sm font-bold text-white"
        >
          Switch to List View
        </button>
      </div>
    );
  }

  return <div ref={mountRef} className="h-full w-full touch-none select-none cursor-grab active:cursor-grabbing" />;
};
