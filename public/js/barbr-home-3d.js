import * as THREE from 'three'
import { GLTFLoader } from '/node_modules/three/examples/jsm/loaders/GLTFLoader.js'
import gsap from '/node_modules/gsap/index.js'
import { ScrollTrigger } from '/node_modules/gsap/ScrollTrigger.js'
import Lenis from '/node_modules/lenis/dist/lenis.mjs'

gsap.registerPlugin(ScrollTrigger)

const stage = document.querySelector('.barbr-stage')
const canvas = document.getElementById('barbr-canvas')

if (stage && canvas) {
  const loadingBadge = document.getElementById('barbr-status-loading')
  const loadedBadge = document.getElementById('barbr-status-loaded')
  const errorBadge = document.getElementById('barbr-status-error')
  const statusText = document.getElementById('barbr-status-text')
  const kickerEl = document.getElementById('barbr-scene-kicker')
  const titleEl = document.getElementById('barbr-scene-title')
  const textEl = document.getElementById('barbr-scene-text')
  const metricCards = [...document.querySelectorAll('[data-barbr-card]')]
  const timelineSteps = [...document.querySelectorAll('[data-barbr-step]')]
  const heroCard = document.querySelector('.home-hero-card')
  const resultsSection = document.querySelector('.home-results')

  const scenes = [
    {
      kicker: 'Real GLB product loaded',
      title: 'Precision grooming, rendered in 3D.',
      text: 'Reálný clipper model je nasvícený, scanovaný a rotovaný jako mission-critical grooming hardware.',
    },
    {
      kicker: 'Premium clipper object',
      title: 'A normal strojek, treated like hardware.',
      text: 'Clipper je středem zkušenosti: warm rim light, scan rings a přehnaně sebevědomý startup jazyk.',
    },
    {
      kicker: 'Powered by human hands*',
      title: 'No cloud. No robot.',
      text: 'Jen barber, křeslo, pláštěnka a jeden ostrý device, který si k vlasům přináší respekt.',
    },
    {
      kicker: 'Clipper Calibration Core',
      title: 'Guard selection as ceremony.',
      text: 'Výběr nástavce probíhá se stejnou vážností jako launch sequence. Fade field se stabilizuje.',
    },
    {
      kicker: 'Edge Detection Layer',
      title: 'Beard geometry locks in.',
      text: 'Line-up engine hlídá hrany, opravuje drift a dává jawline vzhled, který prošel QA.',
    },
    {
      kicker: 'Final Mirror Validation',
      title: 'Deploy your next look.',
      text: 'Bookni grooming protocol dřív, než se tvoje hairline rozhodne pro nechtěný self-update.',
    },
  ]

  const lenis = window.__lenis || new Lenis({
    smoothWheel: true,
    syncTouch: true,
    lerp: 0.08,
  })

  if (!window.__lenis) {
    lenis.on('scroll', ScrollTrigger.update)
    gsap.ticker.add((time) => {
      lenis.raf(time * 1000)
    })
    gsap.ticker.lagSmoothing(0)
  }

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0x090b10, 8, 26)

  const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 100)
  const productRig = new THREE.Group()
  const productAnchor = new THREE.Group()
  const ringGroup = new THREE.Group()
  const markerGroup = new THREE.Group()
  scene.add(productRig)
  productRig.add(productAnchor)
  scene.add(ringGroup)
  scene.add(markerGroup)

  const state = {
    progress: 0,
    mobile: window.innerWidth < 920,
  }

  const lookAtTarget = new THREE.Vector3(0, 0.15, 0)
  const currentLookAt = new THREE.Vector3(0, 0.15, 0)
  const cameraTarget = new THREE.Vector3()

  const setStatus = (mode, text) => {
    if (loadingBadge) loadingBadge.classList.toggle('hidden', mode !== 'loading')
    if (loadedBadge) loadedBadge.classList.toggle('hidden', mode !== 'loaded')
    if (errorBadge) errorBadge.classList.toggle('hidden', mode !== 'error')
    if (text && statusText) {
      statusText.textContent = text
    }
  }

  const baseDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(2.9, 3.25, 0.14, 64),
    new THREE.MeshStandardMaterial({
      color: 0x0f1014,
      metalness: 0.76,
      roughness: 0.32,
      emissive: 0x05070a,
    })
  )
  baseDisc.receiveShadow = true
  baseDisc.position.set(0, -1.4, 0)
  scene.add(baseDisc)

  const baseGlow = new THREE.Mesh(
    new THREE.RingGeometry(3.0, 3.36, 64),
    new THREE.MeshBasicMaterial({
      color: 0xc9a84c,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
    })
  )
  baseGlow.rotation.x = -Math.PI / 2
  baseGlow.position.set(0, -1.32, 0)
  scene.add(baseGlow)

  const glowShell = new THREE.Mesh(
    new THREE.SphereGeometry(2.55, 30, 30),
    new THREE.MeshBasicMaterial({
      color: 0x1b5b95,
      transparent: true,
      opacity: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  )
  scene.add(glowShell)

  const addRing = (radius, tube, color, y, opacity) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, tube, 18, 140),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity })
    )
    ring.rotation.x = Math.PI / 2
    ring.position.y = y
    ringGroup.add(ring)
    return ring
  }

  const scanRings = [
    addRing(2.35, 0.02, 0xc9a84c, -0.92, 0.68),
    addRing(1.65, 0.016, 0xe7eef8, -0.22, 0.42),
    addRing(1.15, 0.013, 0x6f93b8, 0.56, 0.24),
  ]

  const scanLine = new THREE.Mesh(
    new THREE.TorusGeometry(1.78, 0.012, 10, 110),
    new THREE.MeshBasicMaterial({
      color: 0xf5f7fb,
      transparent: true,
      opacity: 0.82,
    })
  )
  scanLine.rotation.x = Math.PI / 2
  scene.add(scanLine)

  for (let index = 0; index < 6; index += 1) {
    const marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075, 0),
      new THREE.MeshStandardMaterial({
        color: index % 2 === 0 ? 0xf5f7fb : 0xb8202f,
        emissive: index % 2 === 0 ? 0x1a2534 : 0x4e0f18,
        metalness: 0.42,
        roughness: 0.32,
      })
    )
    marker.userData = {
      angle: (index / 6) * Math.PI * 2,
      radiusX: 2.2,
      radiusZ: 1.55,
      offset: index * 0.28,
    }
    marker.castShadow = true
    markerGroup.add(marker)
  }

  const particleCount = 900
  const particlePositions = new Float32Array(particleCount * 3)
  for (let index = 0; index < particleCount; index += 1) {
    const i3 = index * 3
    particlePositions[i3] = (Math.random() - 0.5) * 24
    particlePositions[i3 + 1] = (Math.random() - 0.1) * 14
    particlePositions[i3 + 2] = (Math.random() - 0.5) * 24
  }
  const particleGeometry = new THREE.BufferGeometry()
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3))
  const particles = new THREE.Points(
    particleGeometry,
    new THREE.PointsMaterial({
      color: 0xe8edf5,
      size: 0.024,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  )
  scene.add(particles)

  scene.add(new THREE.AmbientLight(0xf4f6fb, 0.74))

  const keyLight = new THREE.DirectionalLight(0xfaf7f0, 2.5)
  keyLight.position.set(5.8, 4.4, 5.8)
  keyLight.castShadow = true
  keyLight.shadow.mapSize.set(2048, 2048)
  keyLight.shadow.bias = -0.00008
  scene.add(keyLight)

  const rimLight = new THREE.PointLight(0xb8202f, 18, 18, 2)
  rimLight.position.set(-4.8, 1.6, -3.8)
  scene.add(rimLight)

  const fillLight = new THREE.PointLight(0x6f93b8, 14, 16, 2)
  fillLight.position.set(3.2, 0.6, 4.1)
  scene.add(fillLight)

  const topGlow = new THREE.PointLight(0xc9a84c, 10, 14, 2)
  topGlow.position.set(0.5, 4, 1.2)
  scene.add(topGlow)

  const updateUi = (progress) => {
    const sceneIndex = Math.min(scenes.length - 1, Math.floor(progress * scenes.length))
    const metricIndex = Math.min(metricCards.length - 1, Math.floor(progress * metricCards.length))
    const active = scenes[sceneIndex]

    if (kickerEl) kickerEl.textContent = active.kicker
    if (titleEl) titleEl.textContent = active.title
    if (textEl) textEl.textContent = active.text

    metricCards.forEach((card, index) => {
      card.classList.toggle('is-active', index === metricIndex)
    })

    timelineSteps.forEach((step, index) => {
      step.classList.toggle('is-active', index <= sceneIndex)
    })
  }

  const resizeRenderer = () => {
    state.mobile = window.innerWidth < 920
    renderer.setSize(window.innerWidth, window.innerHeight, false)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8))
    camera.aspect = window.innerWidth / Math.max(window.innerHeight, 1)
    camera.fov = state.mobile ? 40 : 34
    camera.updateProjectionMatrix()
    productRig.position.x = state.mobile ? 0 : 1.1
    productRig.position.y = state.mobile ? -0.05 : 0.1
  }

  resizeRenderer()

  const loader = new GLTFLoader()
  loader.load(
    '/models/hair-trimmer.glb',
    (gltf) => {
      const model = gltf.scene
      const bounds = new THREE.Box3().setFromObject(model)
      const size = new THREE.Vector3()
      const center = new THREE.Vector3()
      bounds.getSize(size)
      bounds.getCenter(center)

      model.position.sub(center)

      const maxAxis = Math.max(size.x, size.y, size.z) || 1
      const scale = (state.mobile ? 3.45 : 4.7) / maxAxis
      model.scale.setScalar(scale)

      const fitted = new THREE.Box3().setFromObject(model)
      const fittedSize = new THREE.Vector3()
      fitted.getSize(fittedSize)
      model.position.y += fittedSize.y * 0.08

      model.traverse((child) => {
        if (!child.isMesh) {
          return
        }

        child.castShadow = true
        child.receiveShadow = true

        if (child.material) {
          child.material.roughness = THREE.MathUtils.clamp((child.material.roughness ?? 0.6) * 0.92, 0.16, 0.9)
          child.material.metalness = THREE.MathUtils.clamp((child.material.metalness ?? 0.12) + 0.08, 0.05, 0.48)
          child.material.envMapIntensity = 1.12
        }
      })

      productAnchor.add(model)
      setStatus('loaded')
    },
    (event) => {
      if (event.total) {
        const progress = Math.round((event.loaded / event.total) * 100)
        setStatus('loading', `Loading GLB model... ${progress}%`)
      }
    },
    () => {
      setStatus('error')
    }
  )

  gsap.to(state, {
    progress: 1,
    ease: 'none',
    scrollTrigger: {
      trigger: heroCard,
      start: 'top top+=90',
      endTrigger: resultsSection || heroCard,
      end: 'bottom bottom',
      scrub: 1,
      invalidateOnRefresh: true,
    },
    onUpdate: () => {
      const progressFill = document.getElementById('barbr-progress-fill')
      if (progressFill) progressFill.style.transform = `scaleX(${state.progress})`
      updateUi(state.progress)
    },
  })

  const clock = new THREE.Clock()

  const animate = () => {
    const elapsed = clock.getElapsedTime()
    const progress = state.progress
    const xOffset = state.mobile ? 0 : 1.1

    baseDisc.position.x = xOffset
    baseGlow.position.x = xOffset
    glowShell.position.x = xOffset
    ringGroup.position.x = xOffset
    markerGroup.position.x = xOffset
    scanLine.position.x = xOffset

    baseGlow.material.opacity = 0.22 + Math.sin(elapsed * 1.25) * 0.08
    glowShell.scale.setScalar(1 + Math.sin(elapsed * 1.4) * 0.04)
    glowShell.position.y = -0.05

    scanRings.forEach((ring, index) => {
      ring.rotation.z = elapsed * (0.28 + index * 0.12) + progress * (1.3 + index * 0.4)
      ring.position.y = [-0.92, -0.22, 0.56][index] + Math.sin(elapsed * 1.15 + index) * 0.05
    })

    scanLine.position.y = THREE.MathUtils.lerp(-1.08, 1.6, (Math.sin(elapsed * 1.55 + progress * 7) + 1) / 2)

    markerGroup.children.forEach((marker, index) => {
      const { angle, radiusX, radiusZ, offset } = marker.userData
      marker.position.x = Math.cos(elapsed * 0.42 + angle + offset) * radiusX
      marker.position.y = -0.28 + index * 0.16 + Math.sin(elapsed * 1.35 + offset) * 0.1
      marker.position.z = Math.sin(elapsed * 0.42 + angle + offset) * radiusZ
      marker.rotation.x += 0.01
      marker.rotation.y += 0.016
    })

    particles.rotation.y = elapsed * 0.025
    particles.position.y = Math.sin(elapsed * 0.14) * 0.16

    productRig.rotation.y = -0.52 + progress * Math.PI * 1.68
    productRig.rotation.x = -0.08 + Math.sin(progress * Math.PI * 2) * 0.06
    productRig.rotation.z = Math.sin(progress * Math.PI * 2.8) * 0.04

    cameraTarget.set(
      xOffset + Math.sin(progress * Math.PI * 2) * (state.mobile ? 0.85 : 1.35),
      0.6 + Math.sin(progress * Math.PI * 1.2) * 0.4,
      state.mobile ? 7.4 - Math.sin(progress * Math.PI) * 0.55 : 8.8 - Math.sin(progress * Math.PI) * 1.05
    )

    camera.position.lerp(cameraTarget, 0.06)
    lookAtTarget.set(xOffset, 0.22 + Math.sin(progress * Math.PI) * 0.28, 0)
    currentLookAt.lerp(lookAtTarget, 0.08)
    camera.lookAt(currentLookAt)

    renderer.render(scene, camera)
    requestAnimationFrame(animate)
  }

  window.addEventListener('resize', () => {
    resizeRenderer()
    ScrollTrigger.refresh()
  })

  updateUi(0)
  const progressFill = document.getElementById('barbr-progress-fill')
  if (progressFill) progressFill.style.transform = 'scaleX(0)'
  animate()
}
