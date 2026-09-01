import './style.css'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'

gsap.registerPlugin(ScrollTrigger)

const canvas = document.querySelector('.webgl-canvas')
const progressFill = document.querySelector('.progress-fill')
const loadingBadge = document.querySelector('.status-loading')
const loadedBadge = document.querySelector('.status-loaded')
const errorBadge = document.querySelector('.status-error')
const statusText = document.querySelector('.status-text')
const sceneCopies = [...document.querySelectorAll('.scene-copy')]
const hudCards = [...document.querySelectorAll('.hud-card')]
const timelineItems = [...document.querySelectorAll('.timeline-item')]
const heroSection = document.querySelector('.hero-sequence')

const lenis = new Lenis({
  smoothWheel: true,
  syncTouch: true,
  lerp: 0.08,
})

lenis.on('scroll', ScrollTrigger.update)

gsap.ticker.add((time) => {
  lenis.raf(time * 1000)
})

gsap.ticker.lagSmoothing(0)

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
})

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.05
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap

const scene = new THREE.Scene()
scene.fog = new THREE.Fog(0x100904, 8, 22)

const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 100)
camera.position.set(0, 1.1, 9)

const lookAtTarget = new THREE.Vector3(0, 0.4, 0)
const currentLookAt = lookAtTarget.clone()

const productRig = new THREE.Group()
const productAnchor = new THREE.Group()
scene.add(productRig)
productRig.add(productAnchor)

const baseDisc = new THREE.Mesh(
  new THREE.CylinderGeometry(2.7, 3.1, 0.12, 64, 1, false),
  new THREE.MeshStandardMaterial({
    color: 0x24150c,
    metalness: 0.76,
    roughness: 0.34,
    emissive: 0x120700,
  })
)
baseDisc.position.set(0, -1.4, 0)
baseDisc.receiveShadow = true
scene.add(baseDisc)

const baseGlow = new THREE.Mesh(
  new THREE.RingGeometry(2.85, 3.2, 64),
  new THREE.MeshBasicMaterial({
    color: 0xdc5000,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
  })
)
baseGlow.rotation.x = -Math.PI / 2
baseGlow.position.set(0, -1.335, 0)
scene.add(baseGlow)

const ringGroup = new THREE.Group()
scene.add(ringGroup)

const makeRing = (radius, tube, color, y, opacity) => {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 24, 120),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
    })
  )
  ring.rotation.x = Math.PI / 2
  ring.position.y = y
  ringGroup.add(ring)
  return ring
}

const scanRings = [
  makeRing(2.25, 0.02, 0xdc5000, -0.95, 0.7),
  makeRing(1.55, 0.018, 0xffc07b, -0.45, 0.45),
  makeRing(1.1, 0.014, 0xb4682d, 0.4, 0.32),
]

const scanLine = new THREE.Mesh(
  new THREE.TorusGeometry(1.58, 0.01, 10, 120),
  new THREE.MeshBasicMaterial({
    color: 0xffd3a4,
    transparent: true,
    opacity: 0.8,
  })
)
scanLine.rotation.x = Math.PI / 2
scene.add(scanLine)

const glowShell = new THREE.Mesh(
  new THREE.SphereGeometry(2.25, 32, 32),
  new THREE.MeshBasicMaterial({
    color: 0xa94c14,
    transparent: true,
    opacity: 0.08,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
)
glowShell.position.set(0, -0.1, 0)
scene.add(glowShell)

const markerGroup = new THREE.Group()
scene.add(markerGroup)

for (let index = 0; index < 6; index += 1) {
  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.08, 0),
    new THREE.MeshStandardMaterial({
      color: index % 2 === 0 ? 0xffd9b3 : 0xdc5000,
      emissive: index % 2 === 0 ? 0x5a2a0f : 0x662100,
      metalness: 0.45,
      roughness: 0.3,
    })
  )
  const angle = (index / 6) * Math.PI * 2
  marker.position.set(Math.cos(angle) * 2.15, -0.1 + (index % 3) * 0.45, Math.sin(angle) * 1.45)
  marker.userData = {
    angle,
    radiusX: 2.15,
    radiusZ: 1.45,
    offset: index * 0.35,
  }
  marker.castShadow = true
  markerGroup.add(marker)
}

const particlesCount = 900
const particlePositions = new Float32Array(particlesCount * 3)

for (let i = 0; i < particlesCount; i += 1) {
  const i3 = i * 3
  particlePositions[i3] = (Math.random() - 0.5) * 24
  particlePositions[i3 + 1] = (Math.random() - 0.2) * 14
  particlePositions[i3 + 2] = (Math.random() - 0.5) * 24
}

const particleGeometry = new THREE.BufferGeometry()
particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3))

const particleMaterial = new THREE.PointsMaterial({
  color: 0xffd5af,
  size: 0.03,
  transparent: true,
  opacity: 0.7,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
})

const particles = new THREE.Points(particleGeometry, particleMaterial)
scene.add(particles)

const ambientLight = new THREE.AmbientLight(0xffc58c, 0.85)
scene.add(ambientLight)

const keyLight = new THREE.DirectionalLight(0xffe6ca, 2.5)
keyLight.position.set(5.5, 4.5, 5.5)
keyLight.castShadow = true
keyLight.shadow.mapSize.set(2048, 2048)
keyLight.shadow.bias = -0.00008
scene.add(keyLight)

const rimLight = new THREE.PointLight(0xdc5000, 26, 18, 2)
rimLight.position.set(-4.5, 1.6, -3.5)
scene.add(rimLight)

const fillLight = new THREE.PointLight(0xffb36b, 18, 16, 2)
fillLight.position.set(2.8, -0.2, 3.8)
scene.add(fillLight)

const topGlow = new THREE.PointLight(0xffd4aa, 12, 12, 2)
topGlow.position.set(0.3, 3.8, 1.2)
scene.add(topGlow)

const state = {
  progress: 0,
  modelLoaded: false,
}

const viewportState = {
  isMobile: window.innerWidth < 900,
}

const cameraRig = {
  x: 0,
  y: 0.65,
  z: 8.4,
}

const updateActiveScene = (progress) => {
  const sceneIndex = Math.min(sceneCopies.length - 1, Math.floor(progress * sceneCopies.length))
  const hudIndex = Math.min(hudCards.length - 1, Math.floor(progress * hudCards.length))

  sceneCopies.forEach((item, index) => {
    item.classList.toggle('is-active', index === sceneIndex)
  })

  hudCards.forEach((item, index) => {
    item.classList.toggle('is-active', index === hudIndex)
  })

  timelineItems.forEach((item, index) => {
    item.classList.toggle('is-active', index <= sceneIndex)
  })
}

const updateStatus = (mode, text) => {
  loadingBadge.classList.toggle('is-hidden', mode !== 'loading')
  loadedBadge.classList.toggle('is-hidden', mode !== 'loaded')
  errorBadge.classList.toggle('is-hidden', mode !== 'error')
  if (text) {
    statusText.textContent = text
  }
}

const setResponsiveLayout = () => {
  viewportState.isMobile = window.innerWidth < 900
  productRig.position.x = viewportState.isMobile ? 0 : 0.95
  productRig.position.y = viewportState.isMobile ? -0.05 : 0.1
  camera.fov = viewportState.isMobile ? 42 : 34
  camera.updateProjectionMatrix()
}

setResponsiveLayout()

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
    const targetSize = viewportState.isMobile ? 3.3 : 4.1
    const scale = targetSize / maxAxis
    model.scale.setScalar(scale)

    const fittedBox = new THREE.Box3().setFromObject(model)
    const fittedSize = new THREE.Vector3()
    fittedBox.getSize(fittedSize)
    model.position.y += fittedSize.y * 0.08

    model.traverse((child) => {
      if (!child.isMesh) {
        return
      }

      child.castShadow = true
      child.receiveShadow = true

      if (child.material) {
        child.material.roughness = THREE.MathUtils.clamp((child.material.roughness ?? 0.6) * 0.92, 0.14, 0.88)
        child.material.metalness = THREE.MathUtils.clamp((child.material.metalness ?? 0.12) + 0.08, 0.06, 0.45)
        child.material.envMapIntensity = 1.15
      }
    })

    productAnchor.add(model)
    state.modelLoaded = true
    updateStatus('loaded')
  },
  (event) => {
    if (event.total) {
      const progress = Math.round((event.loaded / event.total) * 100)
      updateStatus('loading', `Loading GLB model... ${progress}%`)
    }
  },
  () => {
    updateStatus('error')
  }
)

gsap.to(state, {
  progress: 1,
  ease: 'none',
  scrollTrigger: {
    trigger: heroSection,
    start: 'top top',
    end: 'bottom bottom',
    scrub: 1.2,
    invalidateOnRefresh: true,
  },
  onUpdate: () => {
    progressFill.style.transform = `scaleX(${state.progress})`
    updateActiveScene(state.progress)
  },
})

gsap.fromTo(
  '.scene-copy.is-active',
  { opacity: 1 },
  {
    opacity: 1,
  }
)

document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
  anchor.addEventListener('click', (event) => {
    const target = document.querySelector(anchor.getAttribute('href'))
    if (!target) {
      return
    }
    event.preventDefault()
    lenis.scrollTo(target, { offset: -40, duration: 1.2 })
  })
})

const clock = new THREE.Clock()

const animate = () => {
  const elapsed = clock.getElapsedTime()
  const progress = state.progress

  baseGlow.material.opacity = 0.22 + Math.sin(elapsed * 1.2) * 0.08

  scanRings.forEach((ring, index) => {
    ring.rotation.z = elapsed * (0.24 + index * 0.14) + progress * (1.2 + index * 0.45)
    ring.position.y = [-0.95, -0.45, 0.4][index] + Math.sin(elapsed * 1.2 + index) * 0.05
  })

  scanLine.position.set(productRig.position.x, THREE.MathUtils.lerp(-1.1, 1.55, (Math.sin(elapsed * 1.6 + progress * 7) + 1) / 2), 0)
  glowShell.scale.setScalar(1 + Math.sin(elapsed * 1.5) * 0.04)
  glowShell.position.x = productRig.position.x
  baseDisc.position.x = productRig.position.x
  baseGlow.position.x = productRig.position.x
  ringGroup.position.x = productRig.position.x
  markerGroup.position.x = productRig.position.x

  markerGroup.children.forEach((marker, index) => {
    const { angle, radiusX, radiusZ, offset } = marker.userData
    marker.position.x = Math.cos(elapsed * 0.4 + angle + offset) * radiusX
    marker.position.y = -0.2 + index * 0.18 + Math.sin(elapsed * 1.4 + offset) * 0.12
    marker.position.z = Math.sin(elapsed * 0.4 + angle + offset) * radiusZ
    marker.rotation.x += 0.01
    marker.rotation.y += 0.015
  })

  particles.rotation.y = elapsed * 0.02
  particles.position.y = Math.sin(elapsed * 0.12) * 0.2

  productRig.rotation.y = -0.55 + progress * Math.PI * 1.65
  productRig.rotation.x = -0.08 + Math.sin(progress * Math.PI * 2) * 0.07
  productRig.rotation.z = Math.sin(progress * Math.PI * 3) * 0.045

  const mobileOffset = viewportState.isMobile ? 0 : 0.95
  const orbitRadius = viewportState.isMobile ? 0.8 : 1.4
  cameraRig.x = mobileOffset + Math.sin(progress * Math.PI * 2) * orbitRadius
  cameraRig.y = 0.55 + Math.sin(progress * Math.PI * 1.1) * 0.45
  cameraRig.z = viewportState.isMobile ? 7.4 - Math.sin(progress * Math.PI) * 0.6 : 8.3 - Math.sin(progress * Math.PI) * 1.05

  camera.position.lerp(new THREE.Vector3(cameraRig.x, cameraRig.y, cameraRig.z), 0.06)
  lookAtTarget.set(mobileOffset, 0.18 + Math.sin(progress * Math.PI) * 0.34, 0)
  currentLookAt.lerp(lookAtTarget, 0.08)
  camera.lookAt(currentLookAt)

  renderer.render(scene, camera)
  requestAnimationFrame(animate)
}

animate()

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8))
  camera.aspect = window.innerWidth / window.innerHeight
  setResponsiveLayout()
  ScrollTrigger.refresh()
})

updateActiveScene(0)
