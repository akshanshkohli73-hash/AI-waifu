import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { VRM, VRMLoaderPlugin } from '@pixiv/three-vrm';
import { Mood } from '../types';
import { Upload, Sparkles, AlertCircle, RefreshCw, Compass, RotateCw, RotateCcw, ZoomIn, ZoomOut, Eye, Move, X, Settings } from 'lucide-react';
import JSZip from 'jszip';

interface RikoAvatarProps {
  mood: Mood;
  isSpeaking: boolean;
  onAvatarLoaded?: (name: string) => void;
}

export default function RikoAvatar({ mood, isSpeaking, onAvatarLoaded }: RikoAvatarProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedModelName, setLoadedModelName] = useState<string>("Procedural Riko v1.0");
  const [isVrmLoaded, setIsVrmLoaded] = useState(false);
  const [modelRotationY, setModelRotationY] = useState<number>(180);

  // 💡 HUD Controls States
  const [isPanelOpen, setIsPanelOpen] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'view' | 'face'>('view');
  const [autoBlink, setAutoBlink] = useState<boolean>(true);
  const [eyeOpenness, setEyeOpenness] = useState<number>(100); // 100% means open, 0% means closed (blinked)
  const [expressionMode, setExpressionMode] = useState<'auto' | 'manual'>('auto');
  const [manualExpressions, setManualExpressions] = useState({
    happy: 0,
    angry: 0,
    sad: 0,
    surprised: 0,
    relaxed: 0,
  });

  // Keep references to animate
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const currentVrmRef = useRef<VRM | null>(null);
  const clockRef = useRef<THREE.Clock>(new THREE.Clock());
  const controlsRef = useRef<any>(null);
  const modelRotationYRef = useRef<number>(180);
  
  // 💡 Refs for HUD Controls to access inside the requestAnimationFrame loop
  const autoBlinkRef = useRef<boolean>(true);
  const eyeOpennessRef = useRef<number>(100);
  const expressionModeRef = useRef<'auto' | 'manual'>('auto');
  const manualExpressionsRef = useRef({
    happy: 0,
    angry: 0,
    sad: 0,
    surprised: 0,
    relaxed: 0,
  });
  
  // Procedural Riko Mesh References
  const headGroupRef = useRef<THREE.Group | null>(null);
  const leftEyeRef = useRef<THREE.Mesh | null>(null);
  const rightEyeRef = useRef<THREE.Mesh | null>(null);
  const mouthRef = useRef<THREE.Mesh | null>(null);
  const bodyGroupRef = useRef<THREE.Group | null>(null);
  const leftArmRef = useRef<THREE.Mesh | null>(null);
  const rightArmRef = useRef<THREE.Mesh | null>(null);
  const blushingCheeksRef = useRef<THREE.Group | null>(null);
  const hairGroupRef = useRef<THREE.Group | null>(null);
  const particlesRef = useRef<THREE.Points | null>(null);

  // Mouse position tracker for head look-at
  const mouseRef = useRef({ x: 0, y: 0 });

  // Keep refs in sync with incoming props to prevent tearing down the WebGL context on every state change
  const moodRef = useRef<Mood>(mood);
  const isSpeakingRef = useRef<boolean>(isSpeaking);

  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    autoBlinkRef.current = autoBlink;
  }, [autoBlink]);

  useEffect(() => {
    eyeOpennessRef.current = eyeOpenness;
  }, [eyeOpenness]);

  useEffect(() => {
    expressionModeRef.current = expressionMode;
  }, [expressionMode]);

  useEffect(() => {
    manualExpressionsRef.current = manualExpressions;
  }, [manualExpressions]);

  useEffect(() => {
    modelRotationYRef.current = modelRotationY;
    if (currentVrmRef.current) {
      currentVrmRef.current.scene.rotation.y = (modelRotationY * Math.PI) / 180;
    }
    if (sceneRef.current) {
      const oldProcedural = sceneRef.current.getObjectByName("riko_procedural");
      if (oldProcedural) {
        oldProcedural.rotation.y = ((modelRotationY - 180) * Math.PI) / 180;
      }
    }
  }, [modelRotationY]);

  useEffect(() => {
    const handleMouseMove = (event: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      // Normalize to -1 to 1
      mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, []);

  // 🌐 Helper function to load the beautiful default VRM model
  const loadDefaultVrm = async (scene: THREE.Scene, camera: THREE.PerspectiveCamera) => {
    setLoading(true);
    setError(null);
    try {
      const url = "https://cdn.jsdelivr.net/gh/pixiv/three-vrm@v1.0.8/packages/three-vrm/examples/models/three-vrm-girl.vrm";
      const response = await fetch(url).catch((err) => {
        console.warn("Default VRM fetch bypassed, using high-quality local procedural avatar.", err);
        return null;
      });

      if (!response || !response.ok) {
        console.warn("Could not fetch the default VRM model. Custom procedural backup avatar remains active.");
        setLoading(false);
        return;
      }
      const dataToLoad = await response.arrayBuffer();
      
      const loader = new GLTFLoader();
      loader.register((parser) => new VRMLoaderPlugin(parser));
      
      loader.parse(
        dataToLoad,
        "",
        (gltf) => {
          const vrm = gltf.userData.vrm as VRM;
          if (!vrm) {
            console.warn("Parsed file is not a valid VRM avatar. Using local procedural backup.");
            setLoading(false);
            return;
          }
          
          // Remove procedural Riko if it exists
          const oldProcedural = scene.getObjectByName("riko_procedural");
          if (oldProcedural) {
            scene.remove(oldProcedural);
          }
          
          if (currentVrmRef.current) {
            scene.remove(currentVrmRef.current.scene);
          }
          
          vrm.scene.rotation.y = (modelRotationYRef.current * Math.PI) / 180; // Face the camera or use customized rotation
          vrm.scene.position.set(0, 0, 0);
          scene.add(vrm.scene);
          currentVrmRef.current = vrm;
          
          // Focus camera on head
          const headNode = vrm.humanoid?.getNormalizedBoneNode('head');
          if (headNode) {
            const worldPos = new THREE.Vector3();
            headNode.getWorldPosition(worldPos);
            camera.position.set(0, worldPos.y + 0.08, 0.8);
            if (controlsRef.current) {
              controlsRef.current.target.set(0, worldPos.y, 0);
            } else {
              camera.lookAt(0, worldPos.y, 0);
            }
          } else {
            camera.position.set(0, 1.45, 0.85);
            if (controlsRef.current) {
              controlsRef.current.target.set(0, 1.35, 0);
            } else {
              camera.lookAt(0, 1.35, 0);
            }
          }

          if (controlsRef.current) {
            controlsRef.current.update();
          }
          
          setLoadedModelName("Riko (Default VRM)");
          setIsVrmLoaded(true);
          if (onAvatarLoaded) onAvatarLoaded("Riko (Default VRM)");
          setLoading(false);
        },
        (err: any) => {
          console.warn("Default VRM parsing failed, fallback active:", err);
          setLoading(false);
        }
      );
    } catch (err: any) {
      console.warn("Default VRM load failed, fallback active:", err);
      setLoading(false);
    }
  };

  // Initialize Scene, Camera, Lights, and Procedural Riko
  useEffect(() => {
    if (!containerRef.current) return;

    const width = containerRef.current.clientWidth || 400;
    const height = containerRef.current.clientHeight || 450;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0b10); // Cozy dark slate/anime vibe
    sceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 20);
    camera.position.set(0, 1.25, 2.3); // Zoomed on head/shoulders
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    
    // Clear any previous canvas
    containerRef.current.innerHTML = '';
    containerRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // 🕹️ Setup OrbitControls for immersive 3D scene interactions
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.screenSpacePanning = true;
    controls.minDistance = 0.15;
    controls.maxDistance = 15;
    controls.target.set(0, 1.1, 0);
    controlsRef.current = controls;

    // 💡 Professional Lighting Setup
    // 1. Ambient Light for baseline visibility
    const ambientLight = new THREE.AmbientLight(0xffe3f1, 0.45); // Pinkish tint
    scene.add(ambientLight);

    // 2. Directional Key Light (Warm, high front-right)
    const keyLight = new THREE.DirectionalLight(0xffe6d0, 1.2);
    keyLight.position.set(1.5, 3, 2.5);
    keyLight.castShadow = true;
    scene.add(keyLight);

    // 3. Fill Light (Cool, front-left)
    const fillLight = new THREE.DirectionalLight(0xd0e8ff, 0.6);
    fillLight.position.set(-1.5, 1.5, 1.5);
    scene.add(fillLight);

    // 4. Rim Light (Back light for gorgeous silhouette glow)
    const rimLight = new THREE.DirectionalLight(0xffffff, 1.5);
    rimLight.position.set(0, 2, -3);
    scene.add(rimLight);

    // Grid helper or cute anime grid base
    const grid = new THREE.GridHelper(10, 20, 0xff4b91, 0x1f2130);
    grid.position.y = 0;
    scene.add(grid);

    // Create the beautiful Procedural Anime Waifu (Riko placeholder) or restore the loaded VRM
    if (currentVrmRef.current) {
      const vrm = currentVrmRef.current;
      vrm.scene.rotation.y = (modelRotationYRef.current * Math.PI) / 180; // Face the camera or use customized rotation
      vrm.scene.position.set(0, 0, 0);
      scene.add(vrm.scene);

      // Focus camera on Riko's head/face
      const headNode = vrm.humanoid?.getNormalizedBoneNode('head');
      if (headNode) {
        const worldPos = new THREE.Vector3();
        headNode.getWorldPosition(worldPos);
        camera.position.set(0, worldPos.y + 0.08, 0.8);
        controls.target.set(0, worldPos.y, 0);
      } else {
        camera.position.set(0, 1.45, 0.85);
        controls.target.set(0, 1.35, 0);
      }
      controls.update();
    } else {
      createProceduralRiko(scene);
      // Auto-load default VRM model
      loadDefaultVrm(scene, camera);
    }

    // Resize Handler
    const handleResize = () => {
      if (!containerRef.current || !rendererRef.current || !cameraRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Particle System for expressions/ambient
    const particleGeo = new THREE.BufferGeometry();
    const particleCount = 50;
    const posArray = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount * 3; i += 3) {
      posArray[i] = (Math.random() - 0.5) * 1.5;
      posArray[i + 1] = Math.random() * 1.5 + 0.5;
      posArray[i + 2] = (Math.random() - 0.5) * 1.5;
    }
    particleGeo.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
    const particleMat = new THREE.PointsMaterial({
      size: 0.03,
      color: 0xff4b91,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);
    particlesRef.current = particles;

    // Render & Animation Loop
    let animationFrameId: number;
    let lastBlinkTime = 0;
    let isBlinking = false;
    let blinkDuration = 0.12; // seconds

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);

      if (controlsRef.current) {
        controlsRef.current.update();
      }

      const time = clockRef.current.getElapsedTime();
      const delta = clockRef.current.getDelta();

      // Animating Particles
      if (particlesRef.current) {
        const positions = particlesRef.current.geometry.attributes.position.array as Float32Array;
        for (let i = 1; i < positions.length; i += 3) {
          positions[i] += 0.005; // float upwards
          if (positions[i] > 2.0) {
            positions[i] = 0.5; // reset bottom
          }
        }
        particlesRef.current.geometry.attributes.position.needsUpdate = true;
        // Rotate particles based on mood
        if (moodRef.current === 'flustered') {
          particlesRef.current.rotation.y = time * 0.5;
          (particlesRef.current.material as THREE.PointsMaterial).color.setHex(0xff66cc);
        } else if (moodRef.current === 'angry') {
          particlesRef.current.rotation.y = time * 2;
          (particlesRef.current.material as THREE.PointsMaterial).color.setHex(0xff3333);
        } else {
          particlesRef.current.rotation.y = time * 0.1;
          (particlesRef.current.material as THREE.PointsMaterial).color.setHex(0xff4b91);
        }
      }

      // 1. IF VRM MODEL IS LOADED
      if (currentVrmRef.current) {
        const vrm = currentVrmRef.current;
        vrm.update(delta);

        // Breathing animation (Spine wave)
        const spine = vrm.humanoid?.getNormalizedBoneNode('spine');
        if (spine) {
          spine.rotation.z = Math.sin(time * 1.5) * 0.02;
          spine.rotation.x = Math.sin(time * 1.0) * 0.015 + 0.05; // Slight forward lean
        }

        // Head looking at target (tracking mouse!)
        const neck = vrm.humanoid?.getNormalizedBoneNode('neck');
        const head = vrm.humanoid?.getNormalizedBoneNode('head');
        if (head && neck) {
          const targetX = mouseRef.current.x * 0.25;
          const targetY = mouseRef.current.y * 0.2;
          head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, targetX, 0.1);
          head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, -targetY, 0.1);
        }

        // Arm positioning to look elegant (take out of T-pose!)
        const leftUpperArm = vrm.humanoid?.getNormalizedBoneNode('leftUpperArm');
        const rightUpperArm = vrm.humanoid?.getNormalizedBoneNode('rightUpperArm');
        if (leftUpperArm && rightUpperArm) {
          // Bring arms down from horizontal T-pose
          leftUpperArm.rotation.z = THREE.MathUtils.lerp(leftUpperArm.rotation.z, -1.2, 0.1);
          rightUpperArm.rotation.z = THREE.MathUtils.lerp(rightUpperArm.rotation.z, 1.2, 0.1);
          // Gently sway arms with breathing
          leftUpperArm.rotation.x = Math.sin(time * 1.5) * 0.05;
          rightUpperArm.rotation.x = -Math.sin(time * 1.5) * 0.05;
        }

        // Expression system
        if (vrm.expressionManager) {
          // Reset expressions first
          const expressions = ['happy', 'angry', 'sad', 'surprised', 'relaxed'];
          expressions.forEach(exp => vrm.expressionManager?.setValue(exp, 0));

          if (expressionModeRef.current === 'manual') {
            const manual = manualExpressionsRef.current;
            vrm.expressionManager.setValue('happy', manual.happy / 100);
            vrm.expressionManager.setValue('angry', manual.angry / 100);
            vrm.expressionManager.setValue('sad', manual.sad / 100);
            vrm.expressionManager.setValue('surprised', manual.surprised / 100);
            vrm.expressionManager.setValue('relaxed', manual.relaxed / 100);
          } else {
            // Set active expression based on Riko's mood
            if (moodRef.current === 'happy') {
              vrm.expressionManager.setValue('happy', 1.0);
            } else if (moodRef.current === 'angry') {
              vrm.expressionManager.setValue('angry', 1.0);
            } else if (moodRef.current === 'concerned') {
              vrm.expressionManager.setValue('sad', 0.8);
            } else if (moodRef.current === 'flustered') {
              vrm.expressionManager.setValue('relaxed', 0.9);
              vrm.expressionManager.setValue('happy', 0.4);
            } else if (moodRef.current === 'thinking') {
              vrm.expressionManager.setValue('surprised', 0.3);
              vrm.expressionManager.setValue('relaxed', 0.5);
            }
          }

          // Blinking: Blink every 3-5 seconds or use manual eye openness
          let blinkValue = 0;
          if (autoBlinkRef.current) {
            if (time - lastBlinkTime > (isBlinking ? blinkDuration : Math.random() * 3 + 2)) {
              isBlinking = !isBlinking;
              lastBlinkTime = time;
            }
            blinkValue = isBlinking ? 1.0 : 0;
          } else {
            // Manual Eye Openness control (100% open => blink 0.0, 0% open => blink 1.0)
            blinkValue = 1.0 - (eyeOpennessRef.current / 100);
          }
          vrm.expressionManager.setValue('blink', blinkValue);

          // Lip Sync: mouth opens/closes when speaking
          if (isSpeakingRef.current) {
            const mouthOpen = Math.abs(Math.sin(time * 15)) * 0.85;
            vrm.expressionManager.setValue('aa', mouthOpen);
          } else {
            vrm.expressionManager.setValue('aa', 0);
          }

          vrm.expressionManager.update();
        }
      } 
      
      // 2. ELSE: ANIMATING PROCEDURAL RIKO
      else {
        // Breathing movement
        const breath = Math.sin(time * 2);
        
        if (bodyGroupRef.current) {
          bodyGroupRef.current.position.y = breath * 0.015;
        }

        if (headGroupRef.current) {
          // Bobbing slightly
          headGroupRef.current.position.y = 1.1 + breath * 0.008;
          
          // Head looking at cursor
          const targetRotY = mouseRef.current.x * 0.35;
          const targetRotX = -mouseRef.current.y * 0.2;
          
          headGroupRef.current.rotation.y = THREE.MathUtils.lerp(headGroupRef.current.rotation.y, targetRotY, 0.1);
          headGroupRef.current.rotation.x = THREE.MathUtils.lerp(headGroupRef.current.rotation.x, targetRotX, 0.1);
        }

        // Arm breath sway
        if (leftArmRef.current && rightArmRef.current) {
          leftArmRef.current.rotation.z = -1.25 + Math.sin(time * 2) * 0.03;
          rightArmRef.current.rotation.z = 1.25 - Math.sin(time * 2) * 0.03;
        }

        // Wind sways her hair bangs!
        if (hairGroupRef.current) {
          hairGroupRef.current.children.forEach((child, idx) => {
            if (child instanceof THREE.Mesh) {
              child.rotation.z = Math.sin(time * 3 + idx) * 0.02;
            }
          });
        }

        // Blinking system
        let isEyeClosed = false;
        if (autoBlinkRef.current) {
          if (time - lastBlinkTime > (isBlinking ? blinkDuration : Math.random() * 4 + 2.5)) {
            isBlinking = !isBlinking;
            lastBlinkTime = time;
          }
          isEyeClosed = isBlinking;
        } else {
          isEyeClosed = (eyeOpennessRef.current < 20); // Closed if openness is extremely low
        }

        if (leftEyeRef.current && rightEyeRef.current) {
          let targetEyeScaleY = 1.0;
          if (isEyeClosed) {
            targetEyeScaleY = 0.05;
          } else {
            if (expressionModeRef.current === 'manual') {
              const happyVal = manualExpressionsRef.current.happy / 100;
              targetEyeScaleY = 1.0 - (happyVal * 0.1);
            } else {
              targetEyeScaleY = moodRef.current === 'happy' ? 0.9 : 1.0;
            }
          }
          if (!autoBlinkRef.current) {
            targetEyeScaleY = Math.max(0.05, (eyeOpennessRef.current / 100));
          }
          leftEyeRef.current.scale.y = THREE.MathUtils.lerp(leftEyeRef.current.scale.y, targetEyeScaleY, 0.25);
          rightEyeRef.current.scale.y = THREE.MathUtils.lerp(rightEyeRef.current.scale.y, targetEyeScaleY, 0.25);
        }

        // Blushing behavior based on mood
        if (blushingCheeksRef.current) {
          let blushScale = 0.01;
          if (expressionModeRef.current === 'manual') {
            const happyVal = manualExpressionsRef.current.happy / 100;
            const sadVal = manualExpressionsRef.current.sad / 100;
            blushScale = Math.max(happyVal * 0.4, sadVal * 0.2);
          } else {
            blushScale = moodRef.current === 'flustered' ? 1.0 : (moodRef.current === 'happy' ? 0.4 : 0.01);
          }
          blushingCheeksRef.current.scale.setScalar(THREE.MathUtils.lerp(blushingCheeksRef.current.scale.x, blushScale, 0.1));
        }

        // Lip-sync talking
        if (mouthRef.current) {
          if (isSpeakingRef.current) {
            const talkY = 0.1 + Math.abs(Math.sin(time * 14)) * 1.5;
            const talkX = 1.0 + Math.sin(time * 7) * 0.2;
            mouthRef.current.scale.set(talkX, talkY, 1);
          } else {
            // Static mouth expressions
            let targetScaleY = 0.1;
            let targetScaleX = 1.0;
            if (expressionModeRef.current === 'manual') {
              const happyVal = manualExpressionsRef.current.happy / 100;
              const angryVal = manualExpressionsRef.current.angry / 100;
              if (happyVal > 0) {
                targetScaleY = 0.1 + happyVal * 0.2;
                targetScaleX = 1.0 + happyVal * 0.3;
              } else if (angryVal > 0) {
                targetScaleY = 0.1 - angryVal * 0.05;
                targetScaleX = 1.0 - angryVal * 0.4;
              }
            } else {
              if (moodRef.current === 'happy') {
                targetScaleY = 0.3;
                targetScaleX = 1.3;
              } else if (moodRef.current === 'angry') {
                targetScaleY = 0.05;
                targetScaleX = 0.6;
              }
            }
            mouthRef.current.scale.set(
              THREE.MathUtils.lerp(mouthRef.current.scale.x, targetScaleX, 0.15),
              THREE.MathUtils.lerp(mouthRef.current.scale.y, targetScaleY, 0.15),
              1
            );
          }
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      if (controlsRef.current) {
        controlsRef.current.dispose();
        controlsRef.current = null;
      }
      renderer.dispose();
    };
  }, []);

  // Procedural Anime Character Builder Function
  const createProceduralRiko = (scene: THREE.Scene) => {
    // Riko's parent components
    const rikoGroup = new THREE.Group();
    rikoGroup.name = "riko_procedural";

    // 1. Cute anime body group
    const bodyGroup = new THREE.Group();
    bodyGroupRef.current = bodyGroup;
    rikoGroup.add(bodyGroup);

    // Collar / Uniform base
    const torsoGeo = new THREE.CylinderGeometry(0.18, 0.28, 0.5, 16);
    const torsoMat = new THREE.MeshToonMaterial({ color: 0x1a2238 }); // Deep blue sailor school uniform
    const torso = new THREE.Mesh(torsoGeo, torsoMat);
    torso.position.y = 0.65;
    bodyGroup.add(torso);

    // Cute sailor tie/scarf (red)
    const tieGeo = new THREE.ConeGeometry(0.08, 0.2, 4);
    const tieMat = new THREE.MeshToonMaterial({ color: 0xff3366 });
    const tie = new THREE.Mesh(tieGeo, tieMat);
    tie.position.set(0, 0.72, 0.2);
    tie.rotation.x = -0.2;
    bodyGroup.add(tie);

    // Left Arm (Sleeve)
    const leftArmGeo = new THREE.CylinderGeometry(0.04, 0.045, 0.35, 8);
    const leftArmMat = new THREE.MeshToonMaterial({ color: 0x1a2238 });
    const leftArm = new THREE.Mesh(leftArmGeo, leftArmMat);
    leftArm.position.set(-0.25, 0.65, 0);
    leftArm.rotation.z = -1.25; // relaxed downwards
    bodyGroup.add(leftArm);
    leftArmRef.current = leftArm;

    // Right Arm (Sleeve)
    const rightArmGeo = new THREE.CylinderGeometry(0.04, 0.045, 0.35, 8);
    const rightArmMat = new THREE.MeshToonMaterial({ color: 0x1a2238 });
    const rightArm = new THREE.Mesh(rightArmGeo, rightArmMat);
    rightArm.position.set(0.25, 0.65, 0);
    rightArm.rotation.z = 1.25; // relaxed downwards
    bodyGroup.add(rightArm);
    rightArmRef.current = rightArm;

    // Neck
    const neckGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.15, 8);
    const skinMat = new THREE.MeshToonMaterial({ color: 0xffdfd0 }); // Cute anime skin tone
    const neck = new THREE.Mesh(neckGeo, skinMat);
    neck.position.y = 0.92;
    bodyGroup.add(neck);

    // 2. Riko's Head Group
    const headGroup = new THREE.Group();
    headGroup.position.y = 1.1;
    headGroupRef.current = headGroup;
    rikoGroup.add(headGroup);

    // Head Base (Sphere)
    const headSphereGeo = new THREE.SphereGeometry(0.22, 32, 32);
    const head = new THREE.Mesh(headSphereGeo, skinMat);
    headGroup.add(head);

    // Anime Eyes (Large cartoon eyes)
    const eyeGeo = new THREE.SphereGeometry(0.038, 16, 16);
    const leftEyeMat = new THREE.MeshBasicMaterial({ color: 0xff4b91 }); // Sparkly Magenta/Pink anime eyes
    const rightEyeMat = new THREE.MeshBasicMaterial({ color: 0xff4b91 });

    const leftEye = new THREE.Mesh(eyeGeo, leftEyeMat);
    leftEye.position.set(-0.08, 0.02, 0.18);
    leftEye.scale.set(1.1, 1, 0.2); // flat against face
    headGroup.add(leftEye);
    leftEyeRef.current = leftEye;

    const rightEye = new THREE.Mesh(eyeGeo, rightEyeMat);
    rightEye.position.set(0.08, 0.02, 0.18);
    rightEye.scale.set(1.1, 1, 0.2); // flat against face
    headGroup.add(rightEye);
    rightEyeRef.current = rightEye;

    // Cute Pupils / Sparkle Details in Eyes
    const pupilGeo = new THREE.SphereGeometry(0.015, 8, 8);
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const leftPupil = new THREE.Mesh(pupilGeo, pupilMat);
    leftPupil.position.set(-0.075, 0.03, 0.19);
    leftPupil.scale.set(1, 1, 0.1);
    headGroup.add(leftPupil);

    const rightPupil = new THREE.Mesh(pupilGeo, pupilMat);
    rightPupil.position.set(0.085, 0.03, 0.19);
    rightPupil.scale.set(1, 1, 0.1);
    headGroup.add(rightPupil);

    // Blushing cheeks group (turns on during flustered)
    const blushingCheeks = new THREE.Group();
    const blushGeo = new THREE.SphereGeometry(0.02, 8, 8);
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xff66aa, transparent: true, opacity: 0.7 });
    const leftBlush = new THREE.Mesh(blushGeo, blushMat);
    leftBlush.position.set(-0.09, -0.04, 0.18);
    leftBlush.scale.set(1.5, 0.6, 0.1);
    blushingCheeks.add(leftBlush);

    const rightBlush = new THREE.Mesh(blushGeo, blushMat);
    rightBlush.position.set(0.09, -0.04, 0.18);
    rightBlush.scale.set(1.5, 0.6, 0.1);
    blushingCheeks.add(rightBlush);
    
    blushingCheeks.scale.setScalar(0.01); // start hidden
    headGroup.add(blushingCheeks);
    blushingCheeksRef.current = blushingCheeks;

    // Mouth (Mouth line that scales)
    const mouthGeo = new THREE.SphereGeometry(0.015, 16, 16);
    const mouthMat = new THREE.MeshToonMaterial({ color: 0xaa2233 });
    const mouth = new THREE.Mesh(mouthGeo, mouthMat);
    mouth.position.set(0, -0.06, 0.19);
    mouth.scale.set(1, 0.1, 0.1); // thin smile line initially
    headGroup.add(mouth);
    mouthRef.current = mouth;

    // Anime Hair bangs and back locks (Bubblegum Pink)
    const hairGroup = new THREE.Group();
    const hairMat = new THREE.MeshToonMaterial({ color: 0xff8bb7 }); // Sweet pink hair

    // Back hair dome
    const backHairGeo = new THREE.SphereGeometry(0.24, 16, 16, 0, Math.PI * 2, 0, Math.PI * 0.65);
    const backHair = new THREE.Mesh(backHairGeo, hairMat);
    backHair.position.set(0, 0.02, -0.03);
    hairGroup.add(backHair);

    // Front bangs lock left
    const bangLeftGeo = new THREE.ConeGeometry(0.07, 0.26, 4);
    const bangLeft = new THREE.Mesh(bangLeftGeo, hairMat);
    bangLeft.position.set(-0.09, 0.1, 0.16);
    bangLeft.rotation.z = 0.3;
    bangLeft.rotation.x = -0.2;
    hairGroup.add(bangLeft);

    // Front bangs lock right
    const bangRightGeo = new THREE.ConeGeometry(0.07, 0.26, 4);
    const bangRight = new THREE.Mesh(bangRightGeo, hairMat);
    bangRight.position.set(0.09, 0.1, 0.16);
    bangRight.rotation.z = -0.3;
    bangRight.rotation.x = -0.2;
    hairGroup.add(bangRight);

    // Center bang
    const bangCenterGeo = new THREE.ConeGeometry(0.05, 0.2, 4);
    const bangCenter = new THREE.Mesh(bangCenterGeo, hairMat);
    bangCenter.position.set(0, 0.12, 0.19);
    hairGroup.add(bangCenter);

    // Cute side hair locks (pigtails!)
    const leftPigtailGeo = new THREE.ConeGeometry(0.07, 0.4, 6);
    const leftPigtail = new THREE.Mesh(leftPigtailGeo, hairMat);
    leftPigtail.position.set(-0.2, 0.1, -0.1);
    leftPigtail.rotation.z = 0.5;
    leftPigtail.rotation.x = 0.1;
    hairGroup.add(leftPigtail);

    const rightPigtailGeo = new THREE.ConeGeometry(0.07, 0.4, 6);
    const rightPigtail = new THREE.Mesh(rightPigtailGeo, hairMat);
    rightPigtail.position.set(0.2, 0.1, -0.1);
    rightPigtail.rotation.z = -0.5;
    rightPigtail.rotation.x = 0.1;
    hairGroup.add(rightPigtail);

    // Adorable hair ribbon (Magenta bow)
    const bowMat = new THREE.MeshToonMaterial({ color: 0xff3366 });
    const bowLeftGeo = new THREE.ConeGeometry(0.05, 0.12, 4);
    const bowLeft = new THREE.Mesh(bowLeftGeo, bowMat);
    bowLeft.position.set(-0.06, 0.21, 0.05);
    bowLeft.rotation.z = -Math.PI / 3;
    hairGroup.add(bowLeft);

    const bowRightGeo = new THREE.ConeGeometry(0.05, 0.12, 4);
    const bowRight = new THREE.Mesh(bowRightGeo, bowMat);
    bowRight.position.set(0.06, 0.21, 0.05);
    bowRight.rotation.z = Math.PI / 3;
    hairGroup.add(bowRight);

    const bowCenterGeo = new THREE.SphereGeometry(0.024, 8, 8);
    const bowCenter = new THREE.Mesh(bowCenterGeo, bowMat);
    bowCenter.position.set(0, 0.21, 0.06);
    hairGroup.add(bowCenter);

    headGroup.add(hairGroup);
    hairGroupRef.current = hairGroup;

    scene.add(rikoGroup);
  };

  // 📂 VRM File Upload Handler
  const handleVrmFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError(null);

    const reader = new FileReader();
    reader.onload = async (e) => {
      let arrayBuffer = e.target?.result as ArrayBuffer;
      if (!arrayBuffer) {
        setError("Could not read file data.");
        setLoading(false);
        return;
      }

      let dataToLoad = arrayBuffer;
      let displayFileName = file.name;

      // Check if it is a ZIP file (starts with 'PK', i.e., 0x50 0x4B)
      const header = new Uint8Array(arrayBuffer, 0, 2);
      if (header[0] === 0x50 && header[1] === 0x4b) {
        try {
          const zip = await JSZip.loadAsync(arrayBuffer);
          // Find first non-directory file ending with .vrm, .glb, or .gltf, ignoring macOS metadata
          const modelFileKey = Object.keys(zip.files).find(
            (filename) => {
              const lower = filename.toLowerCase();
              const isModel = lower.endsWith('.vrm') || lower.endsWith('.glb') || lower.endsWith('.gltf');
              const isMacMetadata = filename.includes('__MACOSX') || filename.split('/').pop()?.startsWith('._');
              const isDir = zip.files[filename].dir;
              return isModel && !isMacMetadata && !isDir;
            }
          );

          if (!modelFileKey) {
            setError("The ZIP archive does not contain any .vrm, .glb, or .gltf model files.");
            setLoading(false);
            return;
          }

          // Extract the model file as an ArrayBuffer
          dataToLoad = await zip.files[modelFileKey].async("arraybuffer");
          displayFileName = modelFileKey.split('/').pop() || modelFileKey;
        } catch (zipErr: any) {
          console.error("Failed to extract ZIP archive:", zipErr);
          setError("Failed to unzip the uploaded archive: " + (zipErr.message || zipErr));
          setLoading(false);
          return;
        }
      }

      try {
        const loader = new GLTFLoader();
        // Register VRM Plugin
        loader.register((parser) => new VRMLoaderPlugin(parser));

        // Use direct memory parsing with .parse to bypass CSP/iframe Blob URL fetch issues
        loader.parse(
          dataToLoad,
          "",
          (gltf) => {
            const vrm = gltf.userData.vrm as VRM;
            if (!vrm) {
              throw new Error("Parsed GLTF is not a valid VRM avatar.");
            }

            // Remove existing procedural group
            const scene = sceneRef.current;
            if (scene) {
              const oldProcedural = scene.getObjectByName("riko_procedural");
              if (oldProcedural) {
                scene.remove(oldProcedural);
              }

              // Remove previous VRM if loaded
              if (currentVrmRef.current) {
                scene.remove(currentVrmRef.current.scene);
              }

              // VRM setup and optimization
              vrm.scene.rotation.y = (modelRotationYRef.current * Math.PI) / 180; // Face the camera or use customized rotation
              vrm.scene.position.set(0, 0, 0);
              scene.add(vrm.scene);
              currentVrmRef.current = vrm;

              // Bring the camera to focus on Riko's face
              // Standard VRM models are around 1.4m - 1.6m tall
              const headNode = vrm.humanoid?.getNormalizedBoneNode('head');
              if (headNode) {
                const worldPos = new THREE.Vector3();
                headNode.getWorldPosition(worldPos);
                if (cameraRef.current) {
                  cameraRef.current.position.set(0, worldPos.y + 0.08, 0.8);
                  if (controlsRef.current) {
                    controlsRef.current.target.set(0, worldPos.y, 0);
                  } else {
                    cameraRef.current.lookAt(0, worldPos.y, 0);
                  }
                }
              } else {
                if (cameraRef.current) {
                  cameraRef.current.position.set(0, 1.45, 0.85);
                  if (controlsRef.current) {
                    controlsRef.current.target.set(0, 1.35, 0);
                  } else {
                    cameraRef.current.lookAt(0, 1.35, 0);
                  }
                }
              }

              if (controlsRef.current) {
                controlsRef.current.update();
              }

              setLoadedModelName(displayFileName);
              setIsVrmLoaded(true);
              if (onAvatarLoaded) onAvatarLoaded(displayFileName);
            }
            setLoading(false);
          },
          (err: any) => {
            console.error("VRM loader error:", err);
            setError("Failed to parse VRM. Make sure it is a valid .vrm file.");
            setLoading(false);
          }
        );
      } catch (err: any) {
        console.error("GLTF Loader failed:", err);
        setError("Failed to initialize VRM model. falling back to Procedural Riko.");
        setLoading(false);
      }
    };

    reader.onerror = () => {
      setError("File reading error.");
      setLoading(false);
    };

    reader.readAsArrayBuffer(file);
  };

  const handleResetModel = () => {
    setLoading(true);
    setIsVrmLoaded(false);
    setLoadedModelName("Procedural Riko v1.0");
    if (currentVrmRef.current && sceneRef.current) {
      sceneRef.current.remove(currentVrmRef.current.scene);
      currentVrmRef.current = null;
    }
    if (cameraRef.current) {
      cameraRef.current.position.set(0, 1.25, 2.3);
      if (controlsRef.current) {
        controlsRef.current.target.set(0, 1.1, 0);
        controlsRef.current.update();
      } else {
        cameraRef.current.lookAt(0, 1.1, 0);
      }
    }
    setModelRotationY(180); // Reset rotation to face forward
    setError(null);
    setLoading(false);
  };

  return (
    <div id="riko-avatar-container" className="relative flex flex-col items-center bg-gray-950/80 backdrop-blur-md rounded-2xl border border-pink-500/20 p-4 h-full w-full overflow-hidden shadow-2xl">
      {/* Glow effects */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-48 bg-pink-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/3 w-36 h-36 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Title / Info Bar */}
      <div className="w-full flex items-center justify-between mb-2 z-10">
        <div className="flex items-center gap-2">
          <span className="flex h-2.5 w-2.5 relative">
            <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${isSpeaking ? 'bg-pink-400' : 'bg-green-400'} opacity-75`}></span>
            <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${isSpeaking ? 'bg-pink-500' : 'bg-green-500'}`}></span>
          </span>
          <p className="text-xs font-mono text-gray-400 tracking-wider">
            AVATAR: <span className="text-pink-400 font-bold font-sans">{loadedModelName}</span>
          </p>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-[10px] uppercase tracking-widest px-2 py-0.5 rounded bg-pink-950/50 text-pink-400 border border-pink-500/30 font-bold font-sans">
            Mood: {mood}
          </span>
          {isVrmLoaded && (
            <button 
              id="btn-reset-avatar"
              onClick={handleResetModel} 
              className="p-1 rounded bg-gray-900 hover:bg-gray-800 border border-gray-800 text-gray-400 hover:text-white transition-all cursor-pointer"
              title="Reset to Standard Riko"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Three.js Canvas Container with Relative Wrapper for HUD Overlay */}
      <div className="relative w-full flex-grow min-h-[300px]">
        <div 
          ref={containerRef} 
          id="canvas-3d-renderer"
          className="w-full h-full rounded-xl bg-slate-950/40 border border-gray-800/80 overflow-hidden cursor-crosshair"
        />

        {/* 3D Controls HUD Overlay */}
        {isPanelOpen ? (
          <div 
            className="absolute bottom-2 right-2 bg-slate-900/95 border border-pink-500/30 rounded-xl p-2.5 flex flex-col gap-2 w-[220px] shadow-lg backdrop-blur-md z-20 text-[11px] text-gray-200 select-none transition-all hover:border-pink-500/50"
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-800 pb-1.5 font-bold tracking-wide text-pink-400">
              <div className="flex items-center gap-1">
                <Compass className="h-3 w-3 animate-pulse" />
                <span>RIKO VTUBER PANEL</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[8px] text-pink-300 bg-pink-950/50 px-1 py-0.5 rounded border border-pink-500/20">LIVE</span>
                <button
                  onClick={() => setIsPanelOpen(false)}
                  className="p-1 rounded bg-gray-800 hover:bg-gray-700 hover:text-pink-400 text-gray-400 border border-gray-700 transition-all cursor-pointer"
                  title="Minimize Panel"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </div>
            </div>

            {/* Simple Tab Switcher */}
            <div className="flex border-b border-gray-800 pb-1.5 text-[9px] gap-1 font-semibold">
              <button
                onClick={() => setActiveTab('view')}
                className={`flex-1 py-1 rounded text-center transition-all cursor-pointer ${
                  activeTab === 'view' 
                    ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30' 
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Camera & 3D
              </button>
              <button
                onClick={() => setActiveTab('face')}
                className={`flex-1 py-1 rounded text-center transition-all cursor-pointer ${
                  activeTab === 'face' 
                    ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30' 
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Eyes & Face
              </button>
            </div>

            {/* Tab Content: View/Camera */}
            {activeTab === 'view' && (
              <div className="flex flex-col gap-2">
                {/* Model Rotation Slider */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between font-medium">
                    <span className="text-gray-400">Rotation Y</span>
                    <span className="font-mono text-pink-300">{modelRotationY}°</span>
                  </div>
                  <input 
                    type="range"
                    min="0"
                    max="360"
                    value={modelRotationY}
                    onChange={(e) => setModelRotationY(parseInt(e.target.value))}
                    className="w-full h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-pink-500 animate-none"
                  />
                </div>

                {/* Quick actions panel */}
                <div className="grid grid-cols-2 gap-1">
                  <button
                    onClick={() => setModelRotationY((prev) => (prev + 180) % 360)}
                    className="flex items-center justify-center gap-1 py-1 px-1.5 bg-gray-800 hover:bg-gray-700 active:scale-[0.95] rounded border border-gray-700 hover:border-pink-500/40 text-[9px] font-medium transition-all cursor-pointer text-left"
                    title="Rotate model 180 degrees"
                  >
                    <RotateCw className="h-2.5 w-2.5 text-pink-400 shrink-0" />
                    <span>Flip 180°</span>
                  </button>
                  <button
                    onClick={() => {
                      if (cameraRef.current && controlsRef.current) {
                        cameraRef.current.position.set(0, 1.25, 2.3);
                        controlsRef.current.target.set(0, 1.1, 0);
                        if (currentVrmRef.current) {
                          const headNode = currentVrmRef.current.humanoid?.getNormalizedBoneNode('head');
                          if (headNode) {
                            const worldPos = new THREE.Vector3();
                            headNode.getWorldPosition(worldPos);
                            cameraRef.current.position.set(0, worldPos.y + 0.08, 0.8);
                            controlsRef.current.target.set(0, worldPos.y, 0);
                          } else {
                            cameraRef.current.position.set(0, 1.45, 0.85);
                            controlsRef.current.target.set(0, 1.35, 0);
                          }
                        }
                        controlsRef.current.update();
                        setModelRotationY(180);
                      }
                    }}
                    className="flex items-center justify-center gap-1 py-1 px-1.5 bg-gray-800 hover:bg-gray-700 active:scale-[0.95] rounded border border-gray-700 hover:border-pink-500/40 text-[9px] font-medium transition-all cursor-pointer text-left"
                    title="Reset view to face"
                  >
                    <RotateCcw className="h-2.5 w-2.5 text-pink-400 shrink-0" />
                    <span>Reset View</span>
                  </button>
                </div>

                {/* Tips list */}
                <div className="border-t border-gray-800/80 pt-1 text-[9px] text-gray-500 flex flex-col gap-0.5 leading-normal">
                  <div className="flex items-center gap-1">
                    <Move className="h-2.5 w-2.5 text-pink-500/60" />
                    <span>Drag to rotate scene</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <ZoomIn className="h-2.5 w-2.5 text-pink-500/60" />
                    <span>Scroll to zoom camera</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Eye className="h-2.5 w-2.5 text-pink-500/60" />
                    <span>Right-click drag to pan</span>
                  </div>
                </div>
              </div>
            )}

            {/* Tab Content: Eyes & Face */}
            {activeTab === 'face' && (
              <div className="flex flex-col gap-2">
                {/* Eye Blinking Toggle */}
                <div className="flex items-center justify-between py-0.5">
                  <span className="text-gray-400">Auto Blinking</span>
                  <label className="relative inline-flex items-center cursor-pointer select-none">
                    <input 
                      type="checkbox" 
                      checked={autoBlink}
                      onChange={(e) => setAutoBlink(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-7 h-4 bg-gray-800 rounded-full peer peer-focus:ring-1 peer-focus:ring-pink-300 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-gray-300 after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-pink-600"></div>
                  </label>
                </div>

                {/* Eye Openness Slider */}
                {!autoBlink && (
                  <div className="flex flex-col gap-1 bg-gray-950/40 border border-gray-800/50 p-1.5 rounded-lg">
                    <div className="flex items-center justify-between">
                      <span className="text-pink-300 font-medium text-[10px]">Eye Openness</span>
                      <span className="font-mono text-pink-300">{eyeOpenness}%</span>
                    </div>
                    <input 
                      type="range"
                      min="0"
                      max="100"
                      value={eyeOpenness}
                      onChange={(e) => setEyeOpenness(parseInt(e.target.value))}
                      className="w-full h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-pink-500"
                    />
                    <p className="text-[8px] text-gray-500 mt-0.5">Increase to force eyes open if stuck closed!</p>
                  </div>
                )}

                {/* Expression Mode Switcher */}
                <div className="flex items-center justify-between py-0.5 border-t border-gray-800/60 pt-1.5">
                  <span className="text-gray-400">Expression Mode</span>
                  <div className="flex gap-1 bg-gray-950/60 p-0.5 rounded border border-gray-800">
                    <button
                      onClick={() => setExpressionMode('auto')}
                      className={`px-1.5 py-0.5 rounded-[3px] text-[8px] font-bold transition-all ${
                        expressionMode === 'auto' ? 'bg-pink-500 text-white' : 'text-gray-400'
                      }`}
                    >
                      Auto
                    </button>
                    <button
                      onClick={() => setExpressionMode('manual')}
                      className={`px-1.5 py-0.5 rounded-[3px] text-[8px] font-bold transition-all ${
                        expressionMode === 'manual' ? 'bg-pink-500 text-white' : 'text-gray-400'
                      }`}
                    >
                      Manual
                    </button>
                  </div>
                </div>

                {/* Manual Expression Sliders */}
                {expressionMode === 'manual' && (
                  <div className="flex flex-col gap-1.5 bg-gray-950/40 border border-gray-800/50 p-1.5 rounded-lg max-h-[120px] overflow-y-auto custom-scrollbar">
                    {/* Happy Slider */}
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center justify-between text-[9px]">
                        <span className="text-gray-400">Happy</span>
                        <span className="font-mono text-pink-300">{manualExpressions.happy}%</span>
                      </div>
                      <input 
                        type="range"
                        min="0"
                        max="100"
                        value={manualExpressions.happy}
                        onChange={(e) => setManualExpressions(prev => ({ ...prev, happy: parseInt(e.target.value) }))}
                        className="w-full h-0.5 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-pink-500"
                      />
                    </div>

                    {/* Relaxed Slider */}
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center justify-between text-[9px]">
                        <span className="text-gray-400">Relaxed</span>
                        <span className="font-mono text-pink-300">{manualExpressions.relaxed}%</span>
                      </div>
                      <input 
                        type="range"
                        min="0"
                        max="100"
                        value={manualExpressions.relaxed}
                        onChange={(e) => setManualExpressions(prev => ({ ...prev, relaxed: parseInt(e.target.value) }))}
                        className="w-full h-0.5 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-pink-500"
                      />
                    </div>

                    {/* Sad Slider */}
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center justify-between text-[9px]">
                        <span className="text-gray-400">Sad / Shy</span>
                        <span className="font-mono text-pink-300">{manualExpressions.sad}%</span>
                      </div>
                      <input 
                        type="range"
                        min="0"
                        max="100"
                        value={manualExpressions.sad}
                        onChange={(e) => setManualExpressions(prev => ({ ...prev, sad: parseInt(e.target.value) }))}
                        className="w-full h-0.5 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-pink-500"
                      />
                    </div>

                    {/* Surprised Slider */}
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center justify-between text-[9px]">
                        <span className="text-gray-400">Surprised</span>
                        <span className="font-mono text-pink-300">{manualExpressions.surprised}%</span>
                      </div>
                      <input 
                        type="range"
                        min="0"
                        max="100"
                        value={manualExpressions.surprised}
                        onChange={(e) => setManualExpressions(prev => ({ ...prev, surprised: parseInt(e.target.value) }))}
                        className="w-full h-0.5 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-pink-500"
                      />
                    </div>

                    {/* Angry Slider */}
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center justify-between text-[9px]">
                        <span className="text-gray-400">Angry</span>
                        <span className="font-mono text-pink-300">{manualExpressions.angry}%</span>
                      </div>
                      <input 
                        type="range"
                        min="0"
                        max="100"
                        value={manualExpressions.angry}
                        onChange={(e) => setManualExpressions(prev => ({ ...prev, angry: parseInt(e.target.value) }))}
                        className="w-full h-0.5 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-pink-500"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <button
            onClick={() => setIsPanelOpen(true)}
            className="absolute bottom-2 right-2 bg-slate-900/95 border border-pink-500/40 hover:border-pink-500/80 rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 shadow-lg backdrop-blur-md z-20 text-[10px] text-pink-300 font-bold tracking-wide active:scale-95 transition-all cursor-pointer hover:bg-slate-850"
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <Settings className="h-3.5 w-3.5 text-pink-400" />
            <span>OPEN PANEL</span>
          </button>
        )}
      </div>

      {/* Upload Box Footer */}
      <div className="w-full mt-3 z-10">
        {error && (
          <div className="mb-2 flex items-center gap-2 text-xs text-red-400 bg-red-950/40 border border-red-900/50 p-2 rounded-lg font-sans">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="flex-1 text-left">{error}</span>
          </div>
        )}

        <div className="flex gap-2 items-center">
          <button
            id="btn-trigger-vrm-upload"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading}
            className="flex-1 flex items-center justify-center gap-2 text-xs py-2 px-3 bg-gradient-to-r from-pink-500/20 to-indigo-500/20 hover:from-pink-500/30 hover:to-indigo-500/30 border border-pink-500/30 active:scale-[0.98] rounded-xl text-pink-200 font-medium transition-all disabled:opacity-50 cursor-pointer shadow-lg shadow-pink-950/20"
          >
            {loading ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin text-pink-400" />
                <span>Loading VRM...</span>
              </>
            ) : (
              <>
                <Upload className="h-4 w-4 text-pink-400" />
                <span>Animate Your Custom VRM</span>
              </>
            )}
          </button>
          <input
            id="vrm-file-uploader"
            ref={fileInputRef}
            type="file"
            accept=".vrm,.glb,.gltf,.zip"
            onChange={handleVrmFileUpload}
            className="hidden"
          />
        </div>
        <p className="text-[10px] text-gray-500 text-center mt-1.5 font-sans leading-relaxed">
          Upload any 3D anime .vrm model! Riko's advanced state manager will bring it to life out of T-pose with custom face-tracking, breathing, expressions, and lip-sync!
        </p>
      </div>
    </div>
  );
}
