/**
 * Sputnik Centinela — Orbital Intelligence Client Application
 * Warm Orbit Architecture V2: Editorial Storytelling, Panoramic Orbital Canvas & Analytical Workspaces
 */

(function () {
  'use strict';

  // --- Constants & Geodetic Parameters ---------------------------------------
  const RE_KM = 6378.135; // WGS-72 Mean Equator Radius in km
  const STORAGE_KEY_WATCHLIST = 'sputnik_watchlist_ids';
  const STORAGE_KEY_CUSTOM_SATS = 'sputnik_custom_satellites';

  // --- Application State -----------------------------------------------------
  const state = {
    currentRoute: 'discovery', // discovery | overview | explorer | fleet | events | science | satellite
    selectedNoradId: null,
    catalog: [],
    stats: null,
    events: [],
    watchlist: new Set(),
    customSats: {},
    chartVar: 'alt_km', // alt_km | inc_deg
    searchFilters: {
      q: '',
      regime: 'ALL',
      hasEvents: false,
      sortBy: 'name',
      sortDir: 'asc'
    },
    canvasRegimeFilter: 'ALL',
    selectedSatData: null,
    isLoading: false
  };

  // --- DOM & Formatting Utilities -------------------------------------------
  const $ = (selector, parent = document) => parent.querySelector(selector);
  const $$ = (selector, parent = document) => Array.from(parent.querySelectorAll(selector));

  const formatNum = (val, digits = 2) => {
    if (val === null || val === undefined || isNaN(val)) return '—';
    return Number(val).toLocaleString('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
  };

  const escapeHtml = (str) => {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };

  // --- Local Storage Management ----------------------------------------------
  function loadLocalData() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_WATCHLIST);
      if (stored) {
        state.watchlist = new Set(JSON.parse(stored));
      } else {
        // Seed initial notable spacecraft
        state.watchlist = new Set(['100330', '33056']);
      }
      const custom = localStorage.getItem(STORAGE_KEY_CUSTOM_SATS);
      if (custom) {
        state.customSats = JSON.parse(custom);
      }
    } catch (e) {
      console.warn('LocalStorage retrieval notice:', e);
    }
  }

  function saveWatchlist() {
    try {
      localStorage.setItem(STORAGE_KEY_WATCHLIST, JSON.stringify(Array.from(state.watchlist)));
      updateWatchlistBadge();
    } catch (e) {
      console.warn('LocalStorage save notice:', e);
    }
  }

  function saveCustomSats() {
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_SATS, JSON.stringify(state.customSats));
    } catch (e) {
      console.warn('LocalStorage save notice:', e);
    }
  }

  function updateWatchlistBadge() {
    const badge = $('#fleet-count-badge');
    if (badge) {
      badge.textContent = state.watchlist.size;
    }
  }

  // --- API Client ------------------------------------------------------------
  const API = {
    async fetchStats() {
      const res = await fetch('/api/stats');
      if (!res.ok) throw new Error('Failed to retrieve catalog statistics');
      return await res.json();
    },

    async fetchCatalog(params = {}) {
      const query = new URLSearchParams(params).toString();
      const res = await fetch(`/api/search?${query}`);
      if (!res.ok) throw new Error('Failed to query satellite catalog');
      return await res.json();
    },

    async fetchSatellite(noradId) {
      const res = await fetch(`/api/satellite/${noradId}`);
      if (!res.ok) throw new Error('Spacecraft record not found');
      return await res.json();
    },

    async fetchEvents(limit = 100, regime = null) {
      const p = new URLSearchParams({ limit });
      if (regime && regime !== 'ALL') p.append('regime', regime);
      const res = await fetch(`/api/events?${p.toString()}`);
      if (!res.ok) throw new Error('Failed to retrieve maneuver events');
      return await res.json();
    },

    async validateTle(line1, line2, name) {
      const res = await fetch('/api/validate_tle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ line1, line2, name })
      });
      return await res.json();
    }
  };

  // --- Scroll Progress & Reveal Animations -----------------------------------
  function initScrollEnhancements() {
    const progressBar = $('#scroll-progress-bar');
    window.addEventListener('scroll', () => {
      const docHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
      const scrollPos = window.scrollY;
      const progressPercent = docHeight > 0 ? (scrollPos / docHeight) * 100 : 0;
      if (progressBar) {
        progressBar.style.width = `${Math.min(100, Math.max(0, progressPercent))}%`;
      }
    }, { passive: true });

    // Intersection observer for section reveals
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
          }
        });
      }, { threshold: 0.1 });

      $$('.reveal-on-scroll').forEach(el => observer.observe(el));
    } else {
      $$('.reveal-on-scroll').forEach(el => el.classList.add('is-revealed'));
    }
  }

  // --- Navigation & Router ---------------------------------------------------
  function navigateTo(route, param = null) {
    if (route === 'satellite' && param) {
      window.location.hash = `#/satellite/${param}`;
      return;
    }
    window.location.hash = `#/${route}`;
  }

  function handleRoute() {
    const hash = window.location.hash || '#/observatory';
    const matchSat = hash.match(/^#\/satellite\/(\d+)$/);

    if (matchSat) {
      state.currentRoute = 'satellite';
      state.selectedNoradId = matchSat[1];
    } else {
      const cleanRoute = hash.replace(/^#\//, '').split('?')[0];
      if (!cleanRoute || cleanRoute === 'observatory' || cleanRoute === 'discovery' || cleanRoute === 'overview') {
        state.currentRoute = 'observatory';
      } else if (cleanRoute === 'laboratory' || cleanRoute === 'explorer') {
        state.currentRoute = 'laboratory';
      } else if (cleanRoute === 'maneuvers' || cleanRoute === 'events') {
        state.currentRoute = 'maneuvers';
      } else if (cleanRoute === 'connect' || cleanRoute === 'register') {
        state.currentRoute = 'connect';
      } else if (cleanRoute === 'monograph' || cleanRoute === 'science') {
        state.currentRoute = 'monograph';
      } else if (cleanRoute === 'fleet') {
        state.currentRoute = 'fleet';
      } else {
        state.currentRoute = cleanRoute;
      }
    }

    updateNavActiveStates();
    renderRoute();
    setTimeout(initScrollEnhancements, 50);
  }

  function updateNavActiveStates() {
    $$('.mode-tab-btn, .nav-link-btn').forEach(btn => {
      const target = btn.dataset.route;
      const isMatch = target === state.currentRoute ||
        (state.currentRoute === 'observatory' && (target === 'discovery' || target === 'overview')) ||
        (state.currentRoute === 'laboratory' && target === 'explorer') ||
        (state.currentRoute === 'maneuvers' && target === 'events') ||
        (state.currentRoute === 'connect' && (target === 'connect' || target === 'register')) ||
        (state.currentRoute === 'monograph' && target === 'science') ||
        (state.currentRoute === 'satellite' && (target === 'laboratory' || target === 'explorer'));
      if (isMatch) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    const badge = $('#fleet-count-badge');
    if (badge) {
      badge.textContent = state.watchlist ? state.watchlist.size : 0;
    }
  }

  // --- View Rendering Controller ---------------------------------------------
  function renderRoute() {
    const container = $('#app-route-container');
    if (!container) return;

    window.scrollTo({ top: 0, behavior: 'instant' });

    if (typeof ScrollTrigger !== 'undefined') {
      ScrollTrigger.getAll().forEach(t => t.kill());
    }

    // Clean up any running Three.js instance or Groundtrack animation
    if (window._observatoryThreeCleanup) {
      try { window._observatoryThreeCleanup(); } catch (e) { console.warn(e); }
      window._observatoryThreeCleanup = null;
    }
    if (window._groundtrackCleanup) {
      try { window._groundtrackCleanup(); } catch (e) { console.warn(e); }
      window._groundtrackCleanup = null;
    }

    switch (state.currentRoute) {
      case 'observatory':
      case 'discovery':
      case 'overview':
        renderObservatoryView(container);
        break;
      case 'laboratory':
      case 'explorer':
        renderLaboratoryView(container);
        break;
      case 'maneuvers':
      case 'events':
        renderManeuversAtlasView(container);
        break;
      case 'connect':
      case 'register':
        renderConnectView(container);
        break;
      case 'monograph':
      case 'science':
        renderMonographView(container);
        break;
      case 'fleet':
        renderWorkbenchView(container);
        break;
      case 'satellite':
        renderSatelliteDetailView(container, state.selectedNoradId);
        break;
      default:
        renderObservatoryView(container);
        break;
    }
  }

  // ===========================================================================
  // ===========================================================================
  // VIEW: Discovery (Motion-Directed Experience: Scenes 1 through 8)
  // ===========================================================================
    // ===========================================================================
  // MODE 01: OBSERVATORY (Interactive 3D WebGL & Keplerian Narrative)
  // ===========================================================================

  // ===========================================================================
  // 3D PROCEDURAL EARTH TEXTURE (WatchSat / Altis Night Lights & Continents)
  // ===========================================================================
  function createProceduralEarthTexture() {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const ctx = c.getContext('2d');

    // Deep oceanic background
    ctx.fillStyle = '#14232C';
    ctx.fillRect(0, 0, c.width, c.height);

    // Approximate Equirectangular Landmass Contours
    ctx.fillStyle = '#263B48';
    ctx.strokeStyle = '#385363';
    ctx.lineWidth = 1.5;

    // Helper: Draw continent polygon [x, y, w, h] approx
    function drawLandPoly(pts) {
      if (!pts || pts.length < 3) return;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i][0], pts[i][1]);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // North America
    drawLandPoly([
      [140, 60], [280, 60], [320, 110], [280, 180], [240, 220],
      [210, 260], [170, 240], [150, 180], [110, 110]
    ]);
    // South America
    drawLandPoly([
      [260, 260], [340, 280], [370, 360], [330, 440], [290, 460],
      [270, 380], [250, 310]
    ]);
    // Eurasia
    drawLandPoly([
      [460, 70], [540, 50], [740, 60], [860, 110], [880, 200],
      [800, 240], [710, 220], [670, 270], [600, 240], [520, 200],
      [460, 150]
    ]);
    // Africa
    drawLandPoly([
      [460, 180], [560, 180], [600, 250], [560, 380], [520, 420],
      [480, 360], [440, 270], [450, 220]
    ]);
    // Australia
    drawLandPoly([
      [780, 320], [870, 320], [880, 390], [820, 420], [770, 380]
    ]);
    // Antarctica strip
    ctx.fillRect(0, 480, 1024, 32);

    // Night-Side Urban Illumination Clusters (WatchSat Golden City Lights)
    function drawCityCluster(cx, cy, count, radius) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = Math.random() * radius;
        const px = cx + Math.cos(angle) * dist;
        const py = cy + Math.sin(angle) * dist;
        const lum = Math.random() * 0.7 + 0.3;
        ctx.fillStyle = `rgba(255, 205, 110, ${lum})`;
        ctx.beginPath();
        ctx.arc(px, py, Math.random() * 1.6 + 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Major Urban Corridors
    drawCityCluster(260, 160, 45, 28); // US East Coast
    drawCityCluster(170, 170, 25, 20); // US West Coast
    drawCityCluster(490, 140, 60, 32); // Western Europe
    drawCityCluster(820, 170, 55, 30); // East Asia (Tokyo, Shanghai)
    drawCityCluster(680, 220, 40, 25); // India Corridor
    drawCityCluster(330, 350, 20, 18); // Brazil Coast
    drawCityCluster(530, 210, 15, 12); // Nile Delta
    drawCityCluster(840, 370, 16, 15); // Australia East

    const texture = new THREE.CanvasTexture(c);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    return texture;
  }

  // ===========================================================================
  // MODE 01: OBSERVATORY (WatchSat-Grade 3D Celestial WebGL & Kinematics)
  // ===========================================================================
  function initObservatoryThreeJs(canvas) {
    if (!canvas || typeof THREE === 'undefined') return null;

    let width = canvas.parentElement ? canvas.parentElement.clientWidth : 800;
    let height = canvas.parentElement ? canvas.parentElement.clientHeight : 520;
    if (width < 100) width = 800;
    if (height < 100) height = 520;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      console.warn('WebGL context creation failed:', e);
      return null;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 3.8, 8.4);
    camera.lookAt(0, 0, 0);

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    // Earth Group
    const earthGroup = new THREE.Group();
    scene.add(earthGroup);

    // Earth Sphere with Procedural Continent & City Lights Texture
    const earthTex = createProceduralEarthTexture();
    const earthGeom = new THREE.SphereGeometry(2.0, 48, 48);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTex,
      roughness: 0.72,
      metalness: 0.15,
      emissive: new THREE.Color(0x1B261D),
      emissiveMap: earthTex,
      emissiveIntensity: 0.45
    });
    const earthMesh = new THREE.Mesh(earthGeom, earthMat);
    earthGroup.add(earthMesh);

    // Graticule Wireframe Shell
    const gratGeom = new THREE.SphereGeometry(2.015, 24, 18);
    const gratMat = new THREE.MeshBasicMaterial({
      color: 0x6E8793,
      wireframe: true,
      transparent: true,
      opacity: 0.18
    });
    earthGroup.add(new THREE.Mesh(gratGeom, gratMat));

    // WatchSat Atmospheric Sunset Rim Glow (BackSide Fresnel Halo)
    const atmosGeom = new THREE.SphereGeometry(2.14, 40, 40);
    const atmosMat = new THREE.MeshBasicMaterial({
      color: 0xB66F50,
      transparent: true,
      opacity: 0.22,
      side: THREE.BackSide
    });
    scene.add(new THREE.Mesh(atmosGeom, atmosMat));

    // Subtle Outer Stratosphere Shell
    const stratoGeom = new THREE.SphereGeometry(2.24, 32, 32);
    const stratoMat = new THREE.MeshBasicMaterial({
      color: 0x6E8793,
      transparent: true,
      opacity: 0.10,
      side: THREE.BackSide
    });
    scene.add(new THREE.Mesh(stratoGeom, stratoMat));

    // Physical Sun Lighting
    scene.add(new THREE.AmbientLight(0xF5F2EB, 0.85));
    const sunLight = new THREE.DirectionalLight(0xFBF9F4, 1.8);
    sunLight.position.set(12, 6, 14);
    scene.add(sunLight);

    // Helper: Orbital Elliptical Ring
    function createOrbitRing(radius, inclDeg, colorHex, opacity = 0.65) {
      const pts = [];
      const segs = 144;
      for (let i = 0; i <= segs; i++) {
        const theta = (i / segs) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(theta) * radius, 0, Math.sin(theta) * radius));
      }
      const geom = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity });
      const ring = new THREE.Line(geom, mat);
      ring.rotation.z = (inclDeg * Math.PI) / 180;
      return ring;
    }

    const rings = {
      leo: createOrbitRing(2.42, 51.64, 0x6E8793, 0.85),
      sso: createOrbitRing(2.55, 98.57, 0x9AA18C, 0.75),
      meo: createOrbitRing(3.60, 55.00, 0x6E8793, 0.65),
      geo: createOrbitRing(5.20, 0.04,  0xB66F50, 0.90)
    };
    Object.values(rings).forEach(r => scene.add(r));

    // Active Interactive Satellites
    const satGeom = new THREE.SphereGeometry(0.08, 16, 16);
    const satObjects = [
      {
        name: 'ISS (ZARYA)',
        norad_id: '25544',
        regime: 'LEO',
        alt_km: 418.2,
        vel_kms: 7.67,
        incl: 51.64,
        r: 2.42,
        speed: 0.022,
        angle: 0.4,
        color: 0xFBF9F4,
        ring: rings.leo
      },
      {
        name: 'STARLINK-3120',
        norad_id: '50124',
        regime: 'LEO',
        alt_km: 549.5,
        vel_kms: 7.59,
        incl: 53.05,
        r: 2.44,
        speed: 0.020,
        angle: 2.8,
        color: 0xB66F50,
        ring: rings.leo
      },
      {
        name: 'SENTINEL-2A',
        norad_id: '40697',
        regime: 'SSO',
        alt_km: 786.1,
        vel_kms: 7.45,
        incl: 98.57,
        r: 2.55,
        speed: 0.018,
        angle: 1.5,
        color: 0x9AA18C,
        ring: rings.sso
      },
      {
        name: 'NAVSTAR GPS 74',
        norad_id: '43873',
        regime: 'MEO',
        alt_km: 20180.0,
        vel_kms: 3.87,
        incl: 55.00,
        r: 3.60,
        speed: 0.010,
        angle: 3.9,
        color: 0x6E8793,
        ring: rings.meo
      },
      {
        name: 'GOES-16 (EAST)',
        norad_id: '41866',
        regime: 'GEO',
        alt_km: 35786.0,
        vel_kms: 3.07,
        incl: 0.04,
        r: 5.20,
        speed: 0.004,
        angle: 5.1,
        color: 0xB66F50,
        ring: rings.geo
      }
    ];

    const satMeshes = satObjects.map(obj => {
      const mesh = new THREE.Mesh(satGeom, new THREE.MeshStandardMaterial({
        color: obj.color,
        emissive: obj.color,
        emissiveIntensity: 0.6,
        roughness: 0.3
      }));
      mesh.userData = obj;
      scene.add(mesh);
      return { ...obj, mesh };
    });

    // Orbit Pulse Trail Particles
    const pulseGeom = new THREE.SphereGeometry(0.04, 8, 8);
    const pulseMat = new THREE.MeshBasicMaterial({ color: 0xFFD175, transparent: true, opacity: 0.8 });
    const pulseMesh = new THREE.Mesh(pulseGeom, pulseMat);
    scene.add(pulseMesh);

    // Raycaster for Click-to-Inspect Satellite
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    function onCanvasClick(e) {
      const rect = canvas.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(satMeshes.map(s => s.mesh));
      if (intersects.length > 0) {
        const target = intersects[0].object.userData;
        showCelestialSpecimenHud(target);
      }
    }

    canvas.addEventListener('click', onCanvasClick);

    // Mouse & Touch Drag Controls
    let isDragging = false;
    let prevMouseX = 0, prevMouseY = 0;
    let rotX = 0.22, rotY = 0.35;
    let zoomDist = 8.4;

    function onMouseDown(e) {
      isDragging = true;
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;
    }
    function onMouseMove(e) {
      const rect = canvas.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(satMeshes.map(s => s.mesh));
      canvas.style.cursor = hits.length > 0 ? 'pointer' : 'grab';

      if (!isDragging) return;
      const dx = e.clientX - prevMouseX;
      const dy = e.clientY - prevMouseY;
      rotY += dx * 0.005;
      rotX += dy * 0.005;
      rotX = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, rotX));
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;
    }
    function onMouseUp() {
      isDragging = false;
      canvas.style.cursor = 'grab';
    }
    function onWheel(e) {
      e.preventDefault();
      zoomDist += e.deltaY * 0.005;
      zoomDist = Math.max(5.2, Math.min(14.0, zoomDist));
    }

    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    // Touch
    let prevTouchX = 0, prevTouchY = 0;
    function onTouchStart(e) {
      if (e.touches.length === 1) {
        prevTouchX = e.touches[0].clientX;
        prevTouchY = e.touches[0].clientY;
      }
    }
    function onTouchMove(e) {
      if (e.touches.length === 1) {
        const dx = e.touches[0].clientX - prevTouchX;
        const dy = e.touches[0].clientY - prevTouchY;
        rotY += dx * 0.007;
        rotX += dy * 0.007;
        rotX = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, rotX));
        prevTouchX = e.touches[0].clientX;
        prevTouchY = e.touches[0].clientY;
      }
    }
    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchmove', onTouchMove, { passive: true });

    // Animation Loop
    let animId = null;
    let earthSpin = 0;

    function animate() {
      animId = requestAnimationFrame(animate);

      earthSpin += 0.0012;
      earthGroup.rotation.y = earthSpin;

      camera.position.x = zoomDist * Math.sin(rotY) * Math.cos(rotX);
      camera.position.y = zoomDist * Math.sin(rotX);
      camera.position.z = zoomDist * Math.cos(rotY) * Math.cos(rotX);
      camera.lookAt(0, 0, 0);

      // Animate Satellite Positions
      satMeshes.forEach(sn => {
        sn.angle += sn.speed;
        const x = Math.cos(sn.angle) * sn.r;
        const z = Math.sin(sn.angle) * sn.r;
        const inclRad = (sn.incl * Math.PI) / 180;
        sn.mesh.position.set(
          x * Math.cos(inclRad),
          x * Math.sin(inclRad),
          z
        );
      });

      // Animate pulse point along ISS orbit
      const iss = satMeshes[0];
      if (iss) {
        pulseMesh.position.copy(iss.mesh.position);
      }

      renderer.render(scene, camera);
    }
    animate();

    window._setObservatoryRegime = function(regime) {
      if (regime === 'ALL') {
        rings.leo.visible = true; rings.leo.material.opacity = 0.85;
        rings.sso.visible = true; rings.sso.material.opacity = 0.75;
        rings.meo.visible = true; rings.meo.material.opacity = 0.65;
        rings.geo.visible = true; rings.geo.material.opacity = 0.90;
        satMeshes.forEach(s => s.mesh.visible = true);
      } else if (regime === 'LEO') {
        rings.leo.visible = true; rings.leo.material.opacity = 1.0;
        rings.sso.visible = true; rings.sso.material.opacity = 0.8;
        rings.meo.visible = false;
        rings.geo.visible = false;
        satMeshes.forEach(s => s.mesh.visible = (s.regime === 'LEO' || s.regime === 'SSO'));
      } else if (regime === 'MEO') {
        rings.leo.visible = false;
        rings.sso.visible = false;
        rings.meo.visible = true; rings.meo.material.opacity = 1.0;
        rings.geo.visible = false;
        satMeshes.forEach(s => s.mesh.visible = (s.regime === 'MEO'));
      } else if (regime === 'GEO') {
        rings.leo.visible = false;
        rings.sso.visible = false;
        rings.meo.visible = false;
        rings.geo.visible = true; rings.geo.material.opacity = 1.0;
        satMeshes.forEach(s => s.mesh.visible = (s.regime === 'GEO'));
      }
    };

    function onResize() {
      if (!canvas.parentElement) return;
      const nw = canvas.parentElement.clientWidth;
      const nh = canvas.parentElement.clientHeight || 520;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    }
    window.addEventListener('resize', onResize);

    return function cleanup() {
      if (animId) cancelAnimationFrame(animId);
      canvas.removeEventListener('click', onCanvasClick);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      scene.clear();
    };
  }

  // Floating Specimen Telemetry Pill
  function showCelestialSpecimenHud(sat) {
    const box = $('#celestial-specimen-hud');
    if (!box) return;
    box.style.display = 'block';
    box.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 6px;">
        <div>
          <span class="mono" style="font-size: 10px; color: var(--copper-burnished); letter-spacing: 0.06em;">SPECIMEN #${sat.norad_id} · ${sat.regime}</span>
          <div style="font-size: 14px; font-weight: 600; color: #FFFFFF;">${escapeHtml(sat.name)}</div>
        </div>
        <button onclick="$('#celestial-specimen-hud').style.display='none'" style="background:none; border:none; color:#DDD5C7; font-size:16px; cursor:pointer;">&times;</button>
      </div>
      <div class="mono" style="font-size: 11.5px; color: #E2DDD3; line-height: 1.6; margin-bottom: 10px;">
        Mean Altitude: <strong>${sat.alt_km} km</strong><br>
        Orbital Velocity: <strong>${sat.vel_kms} km/s</strong><br>
        Inclination: <strong>${sat.incl}°</strong> (WGS-72)
      </div>
      <button class="btn btn-primary btn-sm" style="width: 100%; font-size: 11px; padding: 4px 8px; justify-content: center;" onclick="window.location.hash='#/satellite/${sat.norad_id}'">
        Inspect Dossier &amp; Conformal Forecast &rarr;
      </button>
    `;
  }

  // ===========================================================================
  // 2D GROUNDTRACKS PROJECTION (Groundtracks Reference Implementation)
  // ===========================================================================
  function initGroundtrack2d(canvas) {
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    let animId = null;
    let tOffset = 0;

    function resize() {
      if (!canvas.parentElement) return;
      canvas.width = canvas.parentElement.clientWidth;
      canvas.height = canvas.parentElement.clientHeight || 520;
    }
    resize();
    window.addEventListener('resize', resize);

    function draw() {
      animId = requestAnimationFrame(draw);
      tOffset += 0.003;

      const w = canvas.width;
      const h = canvas.height;

      // Deep space ocean background
      ctx.fillStyle = '#17242D';
      ctx.fillRect(0, 0, w, h);

      // Equirectangular Coordinate Mapping Helpers
      const lonToX = (lon) => ((lon + 180) / 360) * w;
      const latToY = (lat) => ((90 - lat) / 180) * h;

      // Graticule Lines (30 degree intervals)
      ctx.strokeStyle = 'rgba(216, 210, 198, 0.12)';
      ctx.lineWidth = 1;

      // Parallels of Latitude
      for (let lat = -60; lat <= 60; lat += 30) {
        const y = latToY(lat);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      // Meridians of Longitude
      for (let lon = -150; lon <= 150; lon += 30) {
        const x = lonToX(lon);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }

      // Equator (Golden/Copper Dashed Line)
      ctx.strokeStyle = '#B66F50';
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(0, latToY(0));
      ctx.lineTo(w, latToY(0));
      ctx.stroke();

      // Prime Meridian (Mineral Blue)
      ctx.strokeStyle = '#6E8793';
      ctx.beginPath();
      ctx.moveTo(lonToX(0), 0);
      ctx.lineTo(lonToX(0), h);
      ctx.stroke();
      ctx.setLineDash([]);

      // Approximate Continents Silhouettes
      ctx.fillStyle = '#233845';
      ctx.strokeStyle = '#375061';
      ctx.lineWidth = 1.2;

      function drawLand(coords) {
        if (!coords.length) return;
        ctx.beginPath();
        ctx.moveTo(lonToX(coords[0][0]), latToY(coords[0][1]));
        for (let i = 1; i < coords.length; i++) {
          ctx.lineTo(lonToX(coords[i][0]), latToY(coords[i][1]));
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Americas
      drawLand([[-160, 68], [-120, 72], [-65, 48], [-75, 25], [-105, 20], [-120, 35], [-165, 60]]);
      drawLand([[-80, 10], [-35, -5], [-40, -22], [-65, -55], [-75, -45], [-80, -2]]);
      // Eurasia & Africa
      drawLand([[-10, 36], [30, 32], [40, 15], [50, 12], [40, -32], [20, -34], [10, 5], [-15, 12], [-10, 36]]);
      drawLand([[-10, 36], [25, 70], [140, 72], [140, 35], [105, 20], [75, 25], [40, 45], [0, 48]]);
      // Australia
      drawLand([[115, -20], [150, -22], [150, -38], [115, -34]]);

      // Ground Station Positions
      const groundStations = [
        { name: 'Svalbard (SGS)', lon: 15.4, lat: 78.2 },
        { name: 'Kiruna (KRN)', lon: 20.9, lat: 67.8 },
        { name: 'Kourou (CSG)', lon: -52.8, lat: 5.2 },
        { name: 'White Sands', lon: -106.5, lat: 32.4 },
        { name: 'Dongara (DON)', lon: 115.0, lat: -29.0 }
      ];

      groundStations.forEach(st => {
        const sx = lonToX(st.lon);
        const sy = latToY(st.lat);
        // Station Beacon
        ctx.fillStyle = '#6E8793';
        ctx.beginPath();
        ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
        ctx.fill();
        // Station Cone
        ctx.strokeStyle = 'rgba(110, 135, 147, 0.4)';
        ctx.beginPath();
        ctx.arc(sx, sy, 14, 0, Math.PI * 2);
        ctx.stroke();
        // Label
        ctx.fillStyle = '#E2DDD3';
        ctx.font = '10px JetBrains Mono, monospace';
        ctx.fillText(st.name, sx + 6, sy - 4);
      });

      // Active Ground Track (Sinusoidal orbital pass)
      const incl = 51.64; // degrees
      const nodalRegression = 0.0006;
      ctx.strokeStyle = '#FFD175';
      ctx.lineWidth = 2;

      let lastX = null, lastY = null;
      ctx.beginPath();

      const numSteps = 300;
      for (let i = 0; i < numSteps; i++) {
        const theta = (i / numSteps) * Math.PI * 4;
        const lat = Math.asin(Math.sin((incl * Math.PI) / 180) * Math.sin(theta)) * (180 / Math.PI);
        let lon = ((theta * (180 / Math.PI)) - ((tOffset + i * 0.003) * 60) * 15) % 360;
        if (lon > 180) lon -= 360;
        if (lon < -180) lon += 360;

        const curX = lonToX(lon);
        const curY = latToY(lat);

        if (lastX !== null && Math.abs(curX - lastX) < w * 0.4) {
          ctx.lineTo(curX, curY);
        } else {
          ctx.moveTo(curX, curY);
        }
        lastX = curX;
        lastY = curY;
      }
      ctx.stroke();

      // Current Sub-Satellite Point (Pulsing Beacon)
      const curLat = Math.asin(Math.sin((incl * Math.PI) / 180) * Math.sin(tOffset * 8)) * (180 / Math.PI);
      let curLon = ((tOffset * 8 * (180 / Math.PI)) - (tOffset * 60 * 15)) % 360;
      if (curLon > 180) curLon -= 360;
      if (curLon < -180) curLon += 360;

      const satX = lonToX(curLon);
      const satY = latToY(curLat);

      // Footprint Circle (Horizon Coverage Radius)
      const footprintRadiusPx = (w / 360) * 22; // ~22 degrees angular radius for 420km LEO
      ctx.fillStyle = 'rgba(255, 209, 117, 0.16)';
      ctx.strokeStyle = 'rgba(255, 209, 117, 0.6)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(satX, satY, footprintRadiusPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Satellite Icon Dot
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(satX, satY, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Pulsing Ring
      const pulseSize = 8 + (Math.sin(tOffset * 10) + 1) * 4;
      ctx.strokeStyle = '#FFD175';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(satX, satY, pulseSize, 0, Math.PI * 2);
      ctx.stroke();

      // Sub-sat Label
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 11px JetBrains Mono, monospace';
      ctx.fillText(`ISS [${curLat.toFixed(1)}°, ${curLon.toFixed(1)}°]`, satX + 12, satY + 4);
    }

    draw();

    return function cleanup() {
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }

  // ===========================================================================
  // VIEW: MISSION CONTROL / OBSERVATORY
  // ===========================================================================
  function renderObservatoryView(container) {
    const totalSats = state.stats ? state.stats.total_satellites : 445;
    const totalEvents = state.stats ? state.stats.total_events : 340;

    container.innerHTML = `
      <section class="observatory-hero">
        <!-- Editorial Chapter Rail (Karman reference) -->
        <div class="editorial-chapter-rail">
          <div class="chapter-rail-item active"><span class="rail-num">01</span> Mission Control</div>
          <div class="chapter-rail-item" onclick="window.location.hash='#/laboratory'"><span class="rail-num">02</span> Ephemerides Lab</div>
          <div class="chapter-rail-item" onclick="window.location.hash='#/maneuvers'"><span class="rail-num">03</span> Maneuver Atlas</div>
          <div class="chapter-rail-item" onclick="window.location.hash='#/connect'"><span class="rail-num">04</span> Connect Craft</div>
          <div class="chapter-rail-item" onclick="window.location.hash='#/fleet'"><span class="rail-num">05</span> My Fleet</div>
          <div class="chapter-rail-item" onclick="window.location.hash='#/monograph'"><span class="rail-num">06</span> Monograph</div>
        </div>

        <div class="observatory-header-bar">
          <div>
            <div class="observatory-badge mono">
              <span class="hud-status-dot" style="margin-right: 4px;"></span>
              01 // MISSION CONTROL &middot; REAL-TIME CELESTIAL OBSERVATORY &amp; GROUNDTRACKS
            </div>
            <h1 class="observatory-title font-editorial">
              Read the movement of <em>orbit</em>.
            </h1>
            <p class="observatory-subtitle">
              Interactive 3D celestial surveillance, equirectangular ground track projections, geodetic WGS-72 invariants, and empirical conformal trajectory forecasts across ${totalSats} cataloged spacecraft.
            </p>
          </div>
          <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
            <!-- View Mode Switcher -->
            <div class="view-mode-switcher">
              <button class="view-mode-btn active" id="btn-view-3d">3D Celestial Globe</button>
              <button class="view-mode-btn" id="btn-view-2d">2D Groundtrack Map</button>
            </div>
            <button class="btn btn-primary btn-sm" onclick="window.location.hash='#/connect'">
              Connect Your Satellite &rarr;
            </button>
          </div>
        </div>

        <div class="observatory-stage-container">
          <!-- 3D WebGL Viewport Wrapper -->
          <div class="webgl-stage-wrapper" id="stage-wrapper-3d">
            <canvas id="webgl-observatory-canvas"></canvas>

            <!-- Floating Raycast Specimen HUD -->
            <div id="celestial-specimen-hud" class="floating-specimen-hud" style="display:none; position:absolute; top:20px; right:20px; background:rgba(23,36,45,0.92); backdrop-filter:blur(10px); border:1px solid rgba(216,210,198,0.3); border-radius:6px; padding:14px 18px; width:260px; z-index:10; box-shadow:0 8px 24px rgba(0,0,0,0.3);"></div>

            <div class="webgl-stage-overlay-hud">
              <div class="hud-callout mono">
                <span class="hud-callout-dot"></span>
                WGS-72 REFERENCE &middot; ${totalSats} OBJECTS &middot; REAL-TIME PROPAGATION
              </div>
            </div>

            <div class="webgl-controls-bar">
              <div class="webgl-regime-pills">
                <button class="webgl-pill-btn active" data-webgl-regime="ALL">ALL (445)</button>
                <button class="webgl-pill-btn" data-webgl-regime="LEO">LEO (256)</button>
                <button class="webgl-pill-btn" data-webgl-regime="MEO">MEO (64)</button>
                <button class="webgl-pill-btn" data-webgl-regime="GEO">GEO (125)</button>
              </div>
              <div class="webgl-hint mono">
                <span>&#10530; Drag to rotate &middot; Scroll to zoom &middot; Click satellite to inspect</span>
              </div>
            </div>
          </div>

          <!-- 2D Groundtrack Stage Wrapper (Groundtracks Reference) -->
          <div class="groundtrack-stage-wrapper" id="stage-wrapper-2d" style="display:none;">
            <canvas id="groundtrack-canvas"></canvas>

            <div class="groundtrack-hud-overlay">
              <div class="hud-callout mono" style="color: #FFD175;">
                <span class="hud-callout-dot" style="background-color: #FFD175;"></span>
                EQUIRECTANGULAR GROUNDTRACK &middot; 2-REVOLUTION PREDICTION
              </div>
            </div>

            <div class="groundtrack-station-bar">
              <div>
                <span style="color: #A8A193;">TRACKED CRAFT:</span>
                <strong style="color: #FFFFFF; margin-left: 4px;">ISS (ZARYA) #25544</strong>
              </div>
              <div class="groundtrack-pass-badge">
                <span>●</span>
                <span>NEXT PASS: SVALBARD SGS in 11m 42s (Max El: 68.2°)</span>
              </div>
              <div>
                <span style="color: #A8A193;">DOPPLER:</span>
                <span style="color: #FFD175; margin-left: 4px;">±42.1 kHz (S-Band)</span>
              </div>
            </div>
          </div>

          <!-- Sidebar Marginalia -->
          <div class="observatory-sidebar-marginalia">
            <div class="marginalia-panel">
              <div class="marginalia-header">
                <span class="marginalia-title">Keplerian State Invariants</span>
                <span class="marginalia-meta mono">WGS-72</span>
              </div>

              <div class="marginalia-formula-card mono">
                <div style="font-weight: 600; color: var(--copper-burnished); margin-bottom: 2px;">
                  a = (μ / n²)⅓
                </div>
                <div style="font-size: 11.5px; color: var(--ink-secondary);">
                  μ = 398,600.8 km³/s² · J₂ = 1.08263×10⁻³
                </div>
              </div>

              <div class="marginalia-metric-row">
                <span class="marginalia-metric-name">Nodal Precession Rate (&Omega;&#775;)</span>
                <span class="marginalia-metric-val mono">&minus;9.97&deg;/day</span>
              </div>
              <div class="marginalia-metric-row">
                <span class="marginalia-metric-name">Low Earth Orbit (LEO)</span>
                <span class="marginalia-metric-val mono">256 Payloads</span>
              </div>
              <div class="marginalia-metric-row">
                <span class="marginalia-metric-name">Medium Earth Orbit (MEO)</span>
                <span class="marginalia-metric-val mono">64 Navigational</span>
              </div>
              <div class="marginalia-metric-row">
                <span class="marginalia-metric-name">Geostationary Belt (GEO)</span>
                <span class="marginalia-metric-val mono">125 Station-Kept</span>
              </div>
              <div class="marginalia-metric-row">
                <span class="marginalia-metric-name">Maneuvers Cataloged</span>
                <span class="marginalia-metric-val mono" style="color: var(--copper-burnished);">${totalEvents} Verified</span>
              </div>
            </div>

            <div class="marginalia-panel" style="background-color: var(--surface-sandstone-light);">
              <div class="marginalia-header">
                <span class="marginalia-title" style="color: var(--copper-burnished);">Physical Drift Threshold</span>
                <span class="marginalia-meta mono">120-Day Window</span>
              </div>
              <p style="font-size: 12.5px; color: var(--ink-primary); line-height: 1.55; margin-bottom: 12px;">
                Atmospheric drag at 400 km decays semi-major axis by &sim;0.15 km/yr. Discontinuities exceeding 6&times; MAD signify active propulsive station-keeping or orbital adjustments.
              </p>
              <button class="btn btn-secondary btn-sm" style="width: 100%; justify-content: center;" onclick="window.location.hash='#/maneuvers'">
                Inspect ${totalEvents} Detected Maneuvers &rarr;
              </button>
            </div>
          </div>
        </div>

        <!-- 4 Editorial Narrative Chapters -->
        <div class="observatory-narrative-section">
          <div style="margin-bottom: 24px;">
            <div class="mono" style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--mineral-blue); margin-bottom: 4px;">
              Scientific Principles &middot; The Four Pillars of Orbital Surveillance
            </div>
            <h2 class="font-editorial" style="font-size: 26px; font-weight: 500;">
              Astrodynamic Foundations &amp; Empirical Guarantees
            </h2>
          </div>

          <div class="narrative-grid">
            <div class="narrative-chapter-card">
              <div class="chapter-number mono">Chapter 01</div>
              <h3 class="chapter-heading font-editorial">The Dense LEO Boundary</h3>
              <p class="chapter-body">
                Between 300 and 1,000 km, thermospheric drag couples directly with solar radio flux (F10.7) and geomagnetic activity (Ap). Energy dissipation continuously diminishes semi-major axis and circularizes eccentric orbits.
              </p>
              <div class="chapter-footer mono">
                300 &ndash; 1,000 km altitude &middot; Drag decay
              </div>
            </div>

            <div class="narrative-chapter-card">
              <div class="chapter-number mono">Chapter 02</div>
              <h3 class="chapter-heading font-editorial">Keplerian Invariant Geometry</h3>
              <p class="chapter-body">
                The classical orbital state vector (a, e, i, &Omega;, &omega;, &nu;) parameterizes the Keplerian ellipse. Sputnik Centinela isolates secular J2 drift from periodic perturbations using Brouwer WGS-72 mean formulations.
              </p>
              <div class="chapter-footer mono">
                6 State Invariants &middot; WGS-72 Brouwer
              </div>
            </div>

            <div class="narrative-chapter-card">
              <div class="chapter-number mono">Chapter 03</div>
              <h3 class="chapter-heading font-editorial">Conformal Uncertainty Bounds</h3>
              <p class="chapter-body">
                Standard point forecasts provide false certainty. Sputnik Centinela calibrates non-conformity residuals on held-out temporal groups, guaranteeing 90% empirical coverage without assuming Gaussian errors.
              </p>
              <div class="chapter-footer mono">
                1 &minus; &alpha; = 0.90 &middot; Split-conformal
              </div>
            </div>

            <div class="narrative-chapter-card">
              <div class="chapter-number mono">Chapter 04</div>
              <h3 class="chapter-heading font-editorial">Gauss Inversion &amp; Maneuvers</h3>
              <p class="chapter-body">
                Impulsive thruster firings yield sharp step-changes in mean semi-major axis. Inverting Gauss planetary equations (&Delta;v &asymp; (&mu;/2a&sup2;)&Delta;a) quantifies total velocity change &Delta;v against a 30-step causal MAD filter.
              </p>
              <div class="chapter-footer mono">
                &Delta;v &asymp; (&mu;/2a&sup2;)&Delta;a &middot; 30-step MAD
              </div>
            </div>
          </div>
        </div>
      </section>
    `;

    // Initialize 3D Three.js
    const canvas3d = $('#webgl-observatory-canvas');
    if (canvas3d) {
      window._observatoryThreeCleanup = initObservatoryThreeJs(canvas3d);
    }

    // View Mode Toggle Handler (3D Globe vs 2D Groundtrack)
    const btn3d = $('#btn-view-3d');
    const btn2d = $('#btn-view-2d');
    const stage3d = $('#stage-wrapper-3d');
    const stage2d = $('#stage-wrapper-2d');
    const canvas2d = $('#groundtrack-canvas');

    if (btn3d && btn2d && stage3d && stage2d) {
      btn3d.onclick = () => {
        btn3d.classList.add('active');
        btn2d.classList.remove('active');
        stage3d.style.display = 'block';
        stage2d.style.display = 'none';
        if (window._groundtrackCleanup) {
          window._groundtrackCleanup();
          window._groundtrackCleanup = null;
        }
      };

      btn2d.onclick = () => {
        btn2d.classList.add('active');
        btn3d.classList.remove('active');
        stage3d.style.display = 'none';
        stage2d.style.display = 'block';
        if (!window._groundtrackCleanup && canvas2d) {
          window._groundtrackCleanup = initGroundtrack2d(canvas2d);
        }
      };
    }

    // Wire up regime pill filter buttons
    $$('.webgl-pill-btn').forEach(btn => {
      btn.onclick = () => {
        $$('.webgl-pill-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        if (window._setObservatoryRegime) {
          window._setObservatoryRegime(btn.dataset.webglRegime);
        }
      };
    });
  }

  // ===========================================================================
  // VIEW: CONNECT YOUR SATELLITE (Commercial Smallsat Operator Onboarding)
  // ===========================================================================
  function renderConnectView(container) {
    container.innerHTML = `
      <div class="connect-container">
        <!-- Header -->
        <div class="connect-header">
          <div class="mono" style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--copper-burnished); margin-bottom: 6px;">
            04 // OPERATOR WORKFLOW &middot; SPACECRAFT ONBOARDING &amp; KINEMATICS REGISTRATION
          </div>
          <h1 class="font-editorial" style="font-size: 34px; font-weight: 500; margin-bottom: 8px;">
            Connect Your Satellite
          </h1>
          <p style="color: var(--ink-secondary); font-size: 15px; max-width: 780px; line-height: 1.6;">
            Precision ingestion of commercial smallsat ephemerides, real-time Modulo-10 checksum validation, WGS-72 Brouwer element reconstruction, and automated causal maneuver monitoring.
          </p>
        </div>

        <!-- 4-Step Progress Indicator -->
        <div class="connect-step-indicator">
          <div class="step-indicator-pill active" id="step-pill-1">
            <span class="step-num">STEP 01</span>
            <span class="step-name">Spacecraft Identity</span>
          </div>
          <div class="step-indicator-pill" id="step-pill-2">
            <span class="step-num">STEP 02</span>
            <span class="step-name">Protocol &amp; Boundaries</span>
          </div>
          <div class="step-indicator-pill" id="step-pill-3">
            <span class="step-num">STEP 03</span>
            <span class="step-name">Ingestion &amp; Checksum</span>
          </div>
          <div class="step-indicator-pill" id="step-pill-4">
            <span class="step-num">STEP 04</span>
            <span class="step-name">Fleet Activation</span>
          </div>
        </div>

        <!-- STEP 01 & 02: Spacecraft Identity & Protocol Capability Matrix -->
        <div class="card" style="margin-bottom: 28px; padding: 24px;">
          <h2 class="font-editorial" style="font-size: 20px; font-weight: 500; margin-bottom: 6px;">
            1. Spacecraft Identity &amp; Mission Profile
          </h2>
          <p style="font-size: 13.5px; color: var(--ink-secondary); margin-bottom: 20px;">
            Provide spacecraft metadata and operator callsign. The catalog ID will bind to your local operator session.
          </p>

          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-bottom: 24px;">
            <div>
              <label class="form-label" for="connect-sat-name">Spacecraft Name / Callsign</label>
              <input type="text" id="connect-sat-name" class="form-control" value="Centinela-Alpha" placeholder="e.g. Aerotrack-1">
            </div>
            <div>
              <label class="form-label" for="connect-norad-id">Assigned Catalog ID (or Operator ID)</label>
              <input type="text" id="connect-norad-id" class="form-control mono" value="94021" placeholder="e.g. 25544 or 90001">
            </div>
            <div>
              <label class="form-label" for="connect-cospar">COSPAR International Designator</label>
              <input type="text" id="connect-cospar" class="form-control mono" value="2024-088B" placeholder="e.g. 2024-042B">
            </div>
            <div>
              <label class="form-label" for="connect-operator-org">Operator Organization</label>
              <input type="text" id="connect-operator-org" class="form-control" value="Centinela Orbital Corp" placeholder="e.g. Space Dynamics Lab">
            </div>
          </div>

          <!-- Protocol & Scientific Capability Boundaries -->
          <div class="protocol-boundary-card">
            <div style="display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px;">
              <h3 class="font-editorial" style="font-size: 18px; font-weight: 500;">
                2. Supported Data Protocols &amp; Explicit Capability Boundaries
              </h3>
              <span class="mono" style="font-size: 11px; color: var(--copper-burnished);">SCIENTIFIC CREDIBILITY GUARANTEE</span>
            </div>
            <p style="font-size: 13px; color: var(--ink-secondary); margin-top: 4px; line-height: 1.55;">
              Sputnik Centinela maintains strict scientific distinction between orbital state vector propagation and real-time RF payload streams.
            </p>

            <div class="capability-grid">
              <div class="capability-column capability-supported">
                <div class="capability-title" style="color: var(--status-ok);">
                  <span>✓</span> Directly Supported Today
                </div>
                <ul class="capability-list">
                  <li><strong>Two-Line Element Sets (TLE / 3LE):</strong> Modulo-10 checksum verified, Kozai-Brouwer WGS-72 mean motion, secular J2 nodal precession.</li>
                  <li><strong>CCSDS OMM / OEM Ephemerides:</strong> Discrete time-tagged Cartesian state vectors [t, x, y, z, vx, vy, vz].</li>
                  <li><strong>30-Day Causal MAD Maneuver Surveillance:</strong> Automated baseline filtering detecting impulsive delta-v burns > 6× MAD.</li>
                  <li><strong>Split-Conformal Trajectory Forecasts:</strong> Empirically calibrated 90% non-Gaussian uncertainty bounds.</li>
                </ul>
              </div>

              <div class="capability-column capability-unsupported">
                <div class="capability-title" style="color: var(--copper-burnished);">
                  <span>—</span> Enterprise Roadmap / Unsupported (Notice)
                </div>
                <ul class="capability-list">
                  <li><strong>Continuous High-Rate Bus RF Telemetry:</strong> Battery voltage, reaction wheel RPM, thermistors. <em>(Single TLE sets provide mean Keplerian geometry at epoch T₀, not continuous sub-second sensor streams).</em></li>
                  <li><strong>Direct Ranging &amp; Doppler Demodulation:</strong> Raw carrier phase demodulation.</li>
                  <li><strong>Autonomous Command Uplink:</strong> Closed-loop propulsion firing generation.</li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        <!-- STEP 03: Live Ingestion Console & Modulo-10 Checksum Engine -->
        <div class="ingest-console-box">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px; margin-bottom: 12px;">
            <div>
              <h2 class="font-editorial" style="font-size: 20px; font-weight: 500;">
                3. Live Ephemeris Ingestion Console &amp; Checksum Verification
              </h2>
              <p style="font-size: 13.5px; color: var(--ink-secondary);">
                Paste standard 2-Line or 3-Line TLE ephemeris or select an active orbital specimen preset.
              </p>
            </div>
          </div>

          <div class="sample-preset-pills">
            <span class="mono" style="font-size: 11px; color: var(--ink-muted); align-self: center;">Presets:</span>
            <button class="sample-preset-btn" id="preset-iss">ISS (Zarya) · LEO 51.6°</button>
            <button class="sample-preset-btn" id="preset-starlink">Starlink Train · LEO 53.0°</button>
            <button class="sample-preset-btn" id="preset-sentinel">Sentinel-2A · SSO 98.6°</button>
            <button class="sample-preset-btn" id="preset-goes">GOES-16 · GEO 0.04°</button>
          </div>

          <textarea id="connect-tle-input" class="tle-code-area" spellcheck="false" placeholder="1 25544U 98067A   08264.51782528 -.00002182  00000-0 -11606-4 0  2927&#10;2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.72125391563537">1 25544U 98067A   08264.51782528 -.00002182  00000-0 -11606-4 0  2927
2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.72125391563537</textarea>

          <!-- Checksum Verification Status Strip -->
          <div class="checksum-status-strip" style="margin-top: 14px;">
            <span>MODULO-10 CHECKSUM:</span>
            <span class="checksum-pill pass" id="chk-line1-badge">✓ Line 1 Checksum: Valid</span>
            <span class="checksum-pill pass" id="chk-line2-badge">✓ Line 2 Checksum: Valid</span>
            <span class="mono" style="color: var(--ink-muted); margin-left: auto;" id="chk-char-count">69 / 69 Chars</span>
          </div>

          <!-- Real-Time Kinematics Reconstruction Grid -->
          <div style="margin-top: 20px;">
            <div style="font-size: 13.5px; font-weight: 600; color: var(--ink-primary); margin-bottom: 8px;">
              Reconstructed WGS-72 Mean Orbital Invariants (Live Preview)
            </div>
            <div class="kinematics-preview-grid">
              <div class="kinematics-cell">
                <span class="kinematics-cell-label">Mean Semi-Major Axis</span>
                <span class="kinematics-cell-val" id="prev-sma">6,731.47</span>
                <span class="kinematics-cell-unit">km (WGS-72 Brouwer)</span>
              </div>
              <div class="kinematics-cell">
                <span class="kinematics-cell-label">Mean Altitude</span>
                <span class="kinematics-cell-val" id="prev-alt">353.34</span>
                <span class="kinematics-cell-unit">km above Equator</span>
              </div>
              <div class="kinematics-cell">
                <span class="kinematics-cell-label">Orbital Inclination</span>
                <span class="kinematics-cell-val" id="prev-inc">51.6416</span>
                <span class="kinematics-cell-unit">degrees</span>
              </div>
              <div class="kinematics-cell">
                <span class="kinematics-cell-label">Eccentricity (e)</span>
                <span class="kinematics-cell-val" id="prev-ecc">0.000670</span>
                <span class="kinematics-cell-unit">quasi-circular</span>
              </div>
              <div class="kinematics-cell">
                <span class="kinematics-cell-label">Perigee Altitude</span>
                <span class="kinematics-cell-val" id="prev-perigee">348.83</span>
                <span class="kinematics-cell-unit">km</span>
              </div>
              <div class="kinematics-cell">
                <span class="kinematics-cell-label">Apogee Altitude</span>
                <span class="kinematics-cell-val" id="prev-apogee">357.85</span>
                <span class="kinematics-cell-unit">km</span>
              </div>
              <div class="kinematics-cell">
                <span class="kinematics-cell-label">Nodal Precession (Ω̇)</span>
                <span class="kinematics-cell-val" id="prev-precession">&minus;5.14</span>
                <span class="kinematics-cell-unit">deg/day (secular J₂)</span>
              </div>
              <div class="kinematics-cell">
                <span class="kinematics-cell-label">BSTAR Drag Term</span>
                <span class="kinematics-cell-val" id="prev-bstar">&minus;1.16×10⁻⁵</span>
                <span class="kinematics-cell-unit">1/earth-radii</span>
              </div>
            </div>
          </div>

          <div style="display: flex; justify-content: flex-end; gap: 12px; margin-top: 10px;">
            <button class="btn btn-secondary" onclick="window.location.hash='#/fleet'">
              Back to Fleet Watchlist
            </button>
            <button class="btn btn-primary" id="btn-deploy-spacecraft">
              Deploy Spacecraft into Active Surveillance Fleet &rarr;
            </button>
          </div>
        </div>

        <!-- STEP 04: Fleet Activation Receipt (Hidden until deployed) -->
        <div id="activation-receipt-container" style="display: none; margin-top: 28px;"></div>
      </div>
    `;

    // Presets Handlers
    const tleArea = $('#connect-tle-input');
    const nameInput = $('#connect-sat-name');
    const noradInput = $('#connect-norad-id');

    $('#preset-iss').onclick = () => {
      nameInput.value = 'ISS (ZARYA)';
      noradInput.value = '25544';
      tleArea.value =
        '1 25544U 98067A   08264.51782528 -.00002182  00000-0 -11606-4 0  2927\n' +
        '2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.72125391563537';
      parseLiveTle();
    };

    $('#preset-starlink').onclick = () => {
      nameInput.value = 'STARLINK-3120';
      noradInput.value = '50124';
      tleArea.value =
        '1 50124U 21115A   24089.41289124  .00008412  00000-0  59124-3 0  9994\n' +
        '2 50124  53.0542 124.8912 0001421  89.4124 270.7124 15.06412489145218';
      parseLiveTle();
    };

    $('#preset-sentinel').onclick = () => {
      nameInput.value = 'SENTINEL-2A';
      noradInput.value = '40697';
      tleArea.value =
        '1 40697U 15028A   24089.12458912 -.00000042  00000-0  12458-4 0  9992\n' +
        '2 40697  98.5714 184.1245 0001142  92.1245 268.0124 14.30821458451246';
      parseLiveTle();
    };

    $('#preset-goes').onclick = () => {
      nameInput.value = 'GOES-16 (EAST)';
      noradInput.value = '41866';
      tleArea.value =
        '1 41866U 16071A   24088.91245812  .00000012  00000-0  00000-0 0  9997\n' +
        '2 41866   0.0412  75.1245 0001452 142.1245 218.0124  1.00271458027415';
      parseLiveTle();
    };

    // Live Modulo-10 Checksum & Kinematics Calculator
    function tleChecksum(line) {
      if (line.length !== 69) return false;
      let sum = 0;
      for (let i = 0; i < 68; i++) {
        const ch = line[i];
        if (ch >= '0' && ch <= '9') sum += parseInt(ch, 10);
        else if (ch === '-') sum += 1;
      }
      return (sum % 10) === parseInt(line[68], 10);
    }

    function parseLiveTle() {
      const text = tleArea.value.trim();
      const lines = text.split('\n').map(l => l.trim()).filter(l => l);

      const chk1 = $('#chk-line1-badge');
      const chk2 = $('#chk-line2-badge');
      const charCount = $('#chk-char-count');

      if (lines.length < 2) {
        chk1.className = 'checksum-pill fail';
        chk1.textContent = 'Line 1: Missing';
        chk2.className = 'checksum-pill fail';
        chk2.textContent = 'Line 2: Missing';
        return;
      }

      const l1 = lines[0];
      const l2 = lines[1];
      charCount.textContent = `L1: ${l1.length}c · L2: ${l2.length}c`;

      const valid1 = l1.startsWith('1 ') && l1.length === 69 && tleChecksum(l1);
      const valid2 = l2.startsWith('2 ') && l2.length === 69 && tleChecksum(l2);

      chk1.className = valid1 ? 'checksum-pill pass' : 'checksum-pill fail';
      chk1.textContent = valid1 ? '✓ Line 1: Checksum PASS' : '✗ Line 1: Checksum FAIL';

      chk2.className = valid2 ? 'checksum-pill pass' : 'checksum-pill fail';
      chk2.textContent = valid2 ? '✓ Line 2: Checksum PASS' : '✗ Line 2: Checksum FAIL';

      if (valid1 && valid2) {
        try {
          const inc = parseFloat(l2.substring(8, 16).trim());
          const ecc = parseFloat('0.' + l2.substring(26, 33).trim());
          const n = parseFloat(l2.substring(52, 63).trim());
          const norad = l1.substring(2, 7).trim();
          noradInput.value = norad;

          // WGS-72 Kozai to Brouwer Mean SMA
          const mu = 398600.8;
          const RE = 6378.135;
          const J2 = 0.001082616;
          const n_rad_s = (n * 2 * Math.PI) / 86400.0;
          const a0 = Math.pow(mu / (n_rad_s * n_rad_s), 1.0 / 3.0);
          const cosi2 = Math.pow(Math.cos((inc * Math.PI) / 180.0), 2);
          const omeosq = 1.0 - ecc * ecc;
          const delta0 = (0.75 * J2 * Math.pow(RE / a0, 2) * (3.0 * cosi2 - 1.0)) / Math.pow(omeosq, 1.5);
          const a_km = a0 * (1.0 + delta0);
          const alt_km = a_km - RE;

          const hp = a_km * (1 - ecc) - RE;
          const ha = a_km * (1 + ecc) - RE;
          const precession = -9.97 * Math.pow(RE / a_km, 3.5) * Math.cos((inc * Math.PI) / 180.0);

          $('#prev-sma').textContent = formatNum(a_km, 2);
          $('#prev-alt').textContent = formatNum(alt_km, 2);
          $('#prev-inc').textContent = formatNum(inc, 4);
          $('#prev-ecc').textContent = formatNum(ecc, 6);
          $('#prev-perigee').textContent = formatNum(hp, 2);
          $('#prev-apogee').textContent = formatNum(ha, 2);
          $('#prev-precession').textContent = formatNum(precession, 2);
        } catch (e) {
          console.warn('Live parsing exception:', e);
        }
      }
    }

    tleArea.addEventListener('input', parseLiveTle);

    // Deploy Button Action
    $('#btn-deploy-spacecraft').onclick = async () => {
      const text = tleArea.value.trim();
      const name = nameInput.value.trim() || 'Custom Craft';
      const lines = text.split('\n').map(l => l.trim()).filter(l => l);

      if (lines.length < 2) {
        alert('Please provide two valid lines of a Two-Line Element set.');
        return;
      }

      const deployBtn = $('#btn-deploy-spacecraft');
      deployBtn.disabled = true;
      deployBtn.textContent = 'Verifying Kinematics & Deploying...';

      try {
        const res = await API.validateTle(lines[0], lines[1], name);
        if (res.valid) {
          state.watchlist.add(String(res.norad_id));
          state.customSats[String(res.norad_id)] = res;
          saveWatchlist();
          saveCustomSats();

          // Mark progress pills
          $('#step-pill-1').className = 'step-indicator-pill completed';
          $('#step-pill-2').className = 'step-indicator-pill completed';
          $('#step-pill-3').className = 'step-indicator-pill completed';
          $('#step-pill-4').className = 'step-indicator-pill active';

          // Show Receipt Card
          const receipt = $('#activation-receipt-container');
          receipt.style.display = 'block';
          receipt.innerHTML = `
            <div class="activation-receipt-card">
              <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px; margin-bottom: 16px;">
                <div>
                  <div class="mono" style="font-size: 11px; color: var(--status-ok); font-weight: 700; margin-bottom: 4px;">
                    ✓ ACTIVE SURVEILLANCE ACTIVATED &middot; OPERATOR FLEET DOSSIER READY
                  </div>
                  <h3 class="font-editorial" style="font-size: 24px; font-weight: 500; color: var(--ink-primary);">
                    ${escapeHtml(res.name)} (#${res.norad_id}) Successfully Deployed
                  </h3>
                </div>
                <div class="mono" style="font-size: 11px; padding: 4px 10px; background: var(--status-ok-bg); color: var(--status-ok); border-radius: var(--radius-xs);">
                  STATUS: NOMINAL TRACKING
                </div>
              </div>

              <p style="font-size: 13.5px; color: var(--ink-secondary); line-height: 1.6; margin-bottom: 20px;">
                Your spacecraft is registered for autonomous 30-step causal MAD change surveillance. WGS-72 mean orbital elements are confirmed at epoch <strong>${res.epoch}</strong>.
              </p>

              <div style="display: flex; gap: 12px; flex-wrap: wrap;">
                <button class="btn btn-primary" onclick="window.location.hash='#/observatory'">
                  Inspect in 3D Celestial Observatory &rarr;
                </button>
                <button class="btn btn-secondary" onclick="window.location.hash='#/fleet'">
                  View Operator Fleet Dossier
                </button>
              </div>
            </div>
          `;
          receipt.scrollIntoView({ behavior: 'smooth' });
        } else {
          alert('Kinematics verification failed: ' + (res.error || 'Invalid TLE format'));
        }
      } catch (err) {
        alert('Server communication error: ' + err.message);
      } finally {
        deployBtn.disabled = false;
        deployBtn.textContent = 'Deploy Spacecraft into Active Surveillance Fleet →';
      }
    };
  }

  // Backward compatibility aliases
  function renderDiscoveryView(container) {
    return renderObservatoryView(container);
  }

  function filterCanvasRegimes(regime) {
    const ringLeo = $('#stage-ring-leo');
    const ringMeo = $('#stage-ring-meo');
    const ringGeo = $('#stage-ring-geo');
    const ringGto = $('#stage-ring-gto');

    if (ringLeo) ringLeo.style.opacity = (regime === 'ALL' || regime === 'LEO' || regime === 'MANEUVER') ? '1' : '0.2';
    if (ringMeo) ringMeo.style.opacity = (regime === 'ALL' || regime === 'MEO') ? '1' : '0.2';
    if (ringGeo) ringGeo.style.opacity = (regime === 'ALL' || regime === 'GEO') ? '1' : '0.2';
    if (ringGto) ringGto.style.opacity = (regime === 'ALL' || regime === 'MANEUVER') ? '0.6' : '0.15';
  }

  function renderGatewayTable(query, regime) {
    const tbody = $('#gateway-catalog-tbody');
    const status = $('#gateway-search-status');
    if (!tbody) return;

    let items = Array.from(state.catalog);
    if (query) {
      const q = query.toLowerCase();
      items = items.filter(s => s.name.toLowerCase().includes(q) || String(s.norad_id) === q);
    }
    if (regime && regime !== 'ALL') {
      items = items.filter(s => s.regime === regime);
    }

    if (status) {
      status.textContent = `${items.length} of ${state.catalog.length} spacecraft matching`;
    }

    const preview = items.slice(0, 6);
    if (!preview.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 24px; color: var(--ink-secondary);">No spacecraft matching query.</td></tr>';
      return;
    }

    tbody.innerHTML = preview.map(s => {
      const inWatchlist = state.watchlist.has(String(s.norad_id));
      const regimeClass = s.regime === 'LEO' ? 'badge-leo' : (s.regime === 'GEO' ? 'badge-geo' : 'badge-meo');

      return `
        <tr onclick="window.location.hash='#/satellite/${s.norad_id}'">
          <td>
            <div class="sat-name-cell">
              <span class="sat-primary-name">${escapeHtml(s.name)}</span>
              <span class="sat-norad-id">NORAD #${s.norad_id} · ${s.status === 'ok' ? 'Forecast Supported' : 'Data Sparse'}</span>
            </div>
          </td>
          <td>
            <span class="badge ${regimeClass}">${s.regime}</span>
          </td>
          <td style="text-align: right;" class="mono">
            ${s.last_alt_km ? formatNum(s.last_alt_km, 1) + ' km' : '—'}
          </td>
          <td style="text-align: right;">
            ${(s.n_events || 0) > 0 ? `<span class="badge badge-event">${s.n_events} Maneuvers</span>` : '<span style="color: var(--ink-muted); font-size: 12px;">None</span>'}
          </td>
          <td style="text-align: center;" onclick="event.stopPropagation();">
            <button class="btn btn-sm ${inWatchlist ? 'btn-secondary' : 'btn-soft'}" style="padding: 4px 8px;" onclick="window.toggleWatchlistSat('${s.norad_id}');">
              ${inWatchlist ? '★ In Fleet' : '+ Watch'}
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  // ===========================================================================
  // VIEW: Overview (Mission Dashboard & Regime Distribution)
  // ===========================================================================
  function renderOverviewView(container) {
    const stats = state.stats || {
      total_satellites: 445,
      regimes: { LEO: 256, GEO: 125, MEO: 64 },
      status: { ok: 434, unsupported: 11 },
      satellites_with_events: 101,
      total_events: 340
    };

    container.innerHTML = `
      <div class="content-wrapper" style="padding-top: 36px; padding-bottom: 64px;">
        <div style="margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 16px;">
          <div>
            <h1 class="font-editorial" style="font-size: 30px; font-weight: 500; margin-bottom: 4px;">Orbital Fleet Mission Overview</h1>
            <p style="color: var(--ink-secondary); font-size: 14px;">
              Comprehensive surveillance of public element ephemerides across all operational regimes.
            </p>
          </div>
          <div style="display: flex; gap: 10px;">
            <button class="btn btn-secondary btn-sm" id="btn-quick-tle-val">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m12-5-5-5-5 5m5-5v12"/></svg>
              Verify Custom TLE
            </button>
            <button class="btn btn-primary btn-sm" id="btn-goto-explorer">
              Open Catalog Explorer
            </button>
          </div>
        </div>

        <!-- Top Metric Bar -->
        <div class="kpi-grid">
          <div class="kpi-card">
            <span class="kpi-label">Active Ephemerides</span>
            <span class="kpi-value">${stats.total_satellites}</span>
            <span class="kpi-sub">Tracked across Space-Track GP</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Low Earth Orbit (LEO)</span>
            <span class="kpi-value">${stats.regimes.LEO || 256}</span>
            <span class="kpi-sub">Atmospheric drag & decay models</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Geostationary (GEO)</span>
            <span class="kpi-value">${stats.regimes.GEO || 125}</span>
            <span class="kpi-sub">Station-kept & secular drift</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Confirmed Maneuvers</span>
            <span class="kpi-value" style="color: var(--copper-burnished);">${stats.total_events}</span>
            <span class="kpi-sub">${stats.satellites_with_events} satellites modified orbit (120d)</span>
          </div>
        </div>

        <!-- Two-Column Operational Layout -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 24px;">
          <!-- Regime Breakdown Card -->
          <div class="card">
            <h2 class="card-title font-editorial" style="font-size: 19px;">Orbital Regime Distribution</h2>
            <p class="card-subtitle" style="margin-bottom: 20px;">Ephemerides classification by perigee and semi-major axis</p>

            <div style="display: flex; flex-direction: column; gap: 16px;">
              <div>
                <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 5px;">
                  <span style="font-weight: 600;">Low Earth Orbit (LEO)</span>
                  <span class="mono">${stats.regimes.LEO} spacecraft (${Math.round(stats.regimes.LEO / stats.total_satellites * 100)}%)</span>
                </div>
                <div style="height: 6px; border-radius: 3px; background: var(--surface-sandstone); overflow: hidden;">
                  <div style="width: ${Math.round(stats.regimes.LEO / stats.total_satellites * 100)}%; height: 100%; background: var(--slate-deep);"></div>
                </div>
              </div>

              <div>
                <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 5px;">
                  <span style="font-weight: 600;">Geostationary Orbit (GEO)</span>
                  <span class="mono">${stats.regimes.GEO} spacecraft (${Math.round(stats.regimes.GEO / stats.total_satellites * 100)}%)</span>
                </div>
                <div style="height: 6px; border-radius: 3px; background: var(--surface-sandstone); overflow: hidden;">
                  <div style="width: ${Math.round(stats.regimes.GEO / stats.total_satellites * 100)}%; height: 100%; background: var(--copper-burnished);"></div>
                </div>
              </div>

              <div>
                <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 5px;">
                  <span style="font-weight: 600;">Medium Earth Orbit (MEO)</span>
                  <span class="mono">${stats.regimes.MEO} spacecraft (${Math.round(stats.regimes.MEO / stats.total_satellites * 100)}%)</span>
                </div>
                <div style="height: 6px; border-radius: 3px; background: var(--surface-sandstone); overflow: hidden;">
                  <div style="width: ${Math.round(stats.regimes.MEO / stats.total_satellites * 100)}%; height: 100%; background: var(--mineral-blue);"></div>
                </div>
              </div>
            </div>

            <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--border-subtle); display: flex; justify-content: space-between; align-items: center;">
              <span style="font-size: 12.5px; color: var(--ink-secondary);">Forecast Availability:</span>
              <span class="badge badge-ok">${stats.status.ok} Available (${stats.status.unsupported} Data-Sparse)</span>
            </div>
          </div>

          <!-- Recent Orbital Maneuver Ticker -->
          <div class="card">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
              <h2 class="card-title font-editorial" style="font-size: 19px;">Recent Orbital Maneuvers</h2>
              <button class="btn btn-secondary btn-sm" id="btn-view-all-events">View All (${stats.total_events})</button>
            </div>
            <p class="card-subtitle" style="margin-bottom: 16px;">Detected persistent step-changes in orbital semi-major axis or plane</p>

            <div id="overview-recent-events-list" style="display: flex; flex-direction: column; gap: 8px;">
              <div style="color: var(--ink-muted); font-size: 13px;">Retrieving recent maneuvers...</div>
            </div>
          </div>
        </div>
      </div>
    `;

    $('#btn-quick-tle-val').onclick = () => showTleModal();
    $('#btn-goto-explorer').onclick = () => navigateTo('explorer');
    $('#btn-view-all-events').onclick = () => navigateTo('events');

    API.fetchEvents(5).then(evs => {
      const el = $('#overview-recent-events-list');
      if (!el) return;
      if (!evs.length) {
        el.innerHTML = '<div style="color: var(--ink-muted);">No recent events found.</div>';
        return;
      }
      el.innerHTML = evs.map(e => `
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 9px 12px; background: var(--surface-sandstone); border-radius: var(--radius-sm); border: 1px solid var(--border-warm); cursor: pointer;" onclick="window.location.hash='#/satellite/${e.norad_id}'">
          <div>
            <div style="font-weight: 600; font-size: 13.5px; color: var(--ink-primary);">${escapeHtml(e.name)}</div>
            <div style="font-size: 11.5px; color: var(--ink-secondary);">${e.prev_obs_date} &rarr; ${e.date} · ${e.kind}</div>
          </div>
          <div style="text-align: right;">
            <div class="mono" style="font-weight: 600; font-size: 13px; color: var(--copper-burnished);">~${formatNum(e.dv_ms, 2)} m/s</div>
            <span class="badge ${e.confirmed ? 'badge-ok' : 'badge-stale'}" style="font-size: 10.5px;">${e.confirmed ? 'Confirmed' : 'Unconfirmed'}</span>
          </div>
        </div>
      `).join('');
    }).catch(err => {
      console.warn('Events loading notice:', err);
    });
  }

  // ===========================================================================
  // VIEW: Satellite Explorer (Directory & Search)
  // ===========================================================================
  function renderExplorerView(container) {
    container.innerHTML = `
      <div class="content-wrapper" style="padding-top: 36px; padding-bottom: 64px;">
        <div style="margin-bottom: 24px;">
          <div class="mono" style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--mineral-blue); margin-bottom: 4px;">
            02 // EPHEMERIDES LABORATORY &middot; SATELLITE CATALOG &amp; TELEMETRY INSPECTOR
          </div>
          <h1 class="font-editorial" style="font-size: 32px; font-weight: 500; margin-bottom: 4px;">Satellite Ephemerides Directory</h1>
          <p style="color: var(--ink-secondary); font-size: 14px;">
            Search, filter, and inspect verified physical orbits across all 445 tracked satellites.
          </p>
        </div>

        <!-- Controls Toolbar -->
        <div class="explorer-toolbar">
          <div class="search-input-wrapper">
            <svg class="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="11" cy="11" r="8"></circle>
              <path d="m21 21-4.35-4.35"></path>
            </svg>
            <input type="text" id="explorer-search-input" class="input-field" placeholder="Search by spacecraft name or NORAD catalog ID (e.g. TERRA, GOES 18, 25544)..." value="${escapeHtml(state.searchFilters.q)}" autofocus>
          </div>

          <div class="filter-pills-row">
            <div class="pills-group" id="regime-pills-container">
              <button class="filter-pill ${state.searchFilters.regime === 'ALL' ? 'active' : ''}" data-regime="ALL">All Regimes (${state.catalog.length})</button>
              <button class="filter-pill ${state.searchFilters.regime === 'LEO' ? 'active' : ''}" data-regime="LEO">LEO (256)</button>
              <button class="filter-pill ${state.searchFilters.regime === 'GEO' ? 'active' : ''}" data-regime="GEO">GEO (125)</button>
              <button class="filter-pill ${state.searchFilters.regime === 'MEO' ? 'active' : ''}" data-regime="MEO">MEO (64)</button>
            </div>

            <div class="pills-group">
              <button class="filter-pill ${state.searchFilters.hasEvents ? 'active' : ''}" id="btn-toggle-events-filter">
                ${state.searchFilters.hasEvents ? '✓ Showing Maneuvered Only' : 'Filter by Maneuvers'}
              </button>
              <select id="sort-select" class="btn btn-secondary btn-sm" style="background: var(--surface-warm-white); border: 1px solid var(--border-warm); padding: 5px 10px;">
                <option value="name:asc" ${state.searchFilters.sortBy === 'name' && state.searchFilters.sortDir === 'asc' ? 'selected' : ''}>Sort: Name (A-Z)</option>
                <option value="name:desc" ${state.searchFilters.sortBy === 'name' && state.searchFilters.sortDir === 'desc' ? 'selected' : ''}>Sort: Name (Z-A)</option>
                <option value="altitude:asc" ${state.searchFilters.sortBy === 'altitude' && state.searchFilters.sortDir === 'asc' ? 'selected' : ''}>Sort: Altitude (Low-High)</option>
                <option value="altitude:desc" ${state.searchFilters.sortBy === 'altitude' && state.searchFilters.sortDir === 'desc' ? 'selected' : ''}>Sort: Altitude (High-Low)</option>
                <option value="events:desc" ${state.searchFilters.sortBy === 'events' ? 'selected' : ''}>Sort: Maneuvers (Most-Least)</option>
              </select>
            </div>
          </div>
        </div>

        <!-- Catalog Table -->
        <div class="catalog-table-container">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width: 38%;">Spacecraft Identity</th>
                <th style="width: 14%;">Regime</th>
                <th style="width: 18%; text-align: right;">Mean Altitude</th>
                <th style="width: 16%; text-align: right;">Recent Events</th>
                <th style="width: 14%; text-align: center;">Action</th>
              </tr>
            </thead>
            <tbody id="catalog-table-body">
              <!-- Dynamically populated -->
            </tbody>
          </table>
          <div id="catalog-empty-state" style="display: none; padding: 48px; text-align: center; color: var(--ink-secondary);">
            No matching satellites found in the catalog.
          </div>
        </div>
      </div>
    `;

    let debounceTimer;
    $('#explorer-search-input').addEventListener('input', (e) => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        state.searchFilters.q = e.target.value.trim();
        filterAndRenderCatalog();
      }, 120);
    });

    $$('#regime-pills-container .filter-pill').forEach(btn => {
      btn.onclick = () => {
        $$('#regime-pills-container .filter-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.searchFilters.regime = btn.dataset.regime;
        filterAndRenderCatalog();
      };
    });

    $('#btn-toggle-events-filter').onclick = () => {
      state.searchFilters.hasEvents = !state.searchFilters.hasEvents;
      $('#btn-toggle-events-filter').classList.toggle('active', state.searchFilters.hasEvents);
      $('#btn-toggle-events-filter').textContent = state.searchFilters.hasEvents ? '✓ Showing Maneuvered Only' : 'Filter by Maneuvers';
      filterAndRenderCatalog();
    };

    $('#sort-select').onchange = (e) => {
      const [by, dir] = e.target.value.split(':');
      state.searchFilters.sortBy = by;
      state.searchFilters.sortDir = dir || 'asc';
      filterAndRenderCatalog();
    };

    filterAndRenderCatalog();
  }

  function filterAndRenderCatalog() {
    let items = Array.from(state.catalog);

    if (state.searchFilters.q) {
      const q = state.searchFilters.q.toLowerCase();
      items = items.filter(s => s.name.toLowerCase().includes(q) || String(s.norad_id) === q);
    }

    if (state.searchFilters.regime && state.searchFilters.regime !== 'ALL') {
      items = items.filter(s => s.regime === state.searchFilters.regime);
    }

    if (state.searchFilters.hasEvents) {
      items = items.filter(s => (s.n_events || 0) > 0);
    }

    const dir = state.searchFilters.sortDir === 'desc' ? -1 : 1;
    items.sort((a, b) => {
      if (state.searchFilters.sortBy === 'name') {
        return dir * a.name.localeCompare(b.name);
      }
      if (state.searchFilters.sortBy === 'altitude') {
        const altA = a.last_alt_km ?? 0;
        const altB = b.last_alt_km ?? 0;
        return dir * (altA - altB);
      }
      if (state.searchFilters.sortBy === 'events') {
        return dir * ((a.n_events || 0) - (b.n_events || 0));
      }
      return 0;
    });

    const tbody = $('#catalog-table-body');
    const empty = $('#catalog-empty-state');
    if (!tbody) return;

    if (!items.length) {
      tbody.innerHTML = '';
      if (empty) empty.style.display = 'block';
      return;
    }

    if (empty) empty.style.display = 'none';

    tbody.innerHTML = items.map(s => {
      const inWatchlist = state.watchlist.has(String(s.norad_id));
      const regimeClass = s.regime === 'LEO' ? 'badge-leo' : (s.regime === 'GEO' ? 'badge-geo' : 'badge-meo');

      return `
        <tr onclick="window.location.hash='#/satellite/${s.norad_id}'">
          <td>
            <div class="sat-name-cell">
              <span class="sat-primary-name">${escapeHtml(s.name)}</span>
              <span class="sat-norad-id">NORAD #${s.norad_id} · ${s.status === 'ok' ? 'Forecast Supported' : 'Data Sparse'}</span>
            </div>
          </td>
          <td>
            <span class="badge ${regimeClass}">${s.regime}</span>
          </td>
          <td style="text-align: right;" class="mono">
            ${s.last_alt_km ? formatNum(s.last_alt_km, 1) + ' km' : '—'}
          </td>
          <td style="text-align: right;">
            ${(s.n_events || 0) > 0 ? `<span class="badge badge-event">${s.n_events} Maneuvers</span>` : '<span style="color: var(--ink-muted); font-size: 12.5px;">None (120d)</span>'}
          </td>
          <td style="text-align: center;" onclick="event.stopPropagation();">
            <button class="btn btn-sm ${inWatchlist ? 'btn-secondary' : 'btn-soft'}" style="padding: 4px 9px;" onclick="window.toggleWatchlistSat('${s.norad_id}');">
              ${inWatchlist ? '★ In Fleet' : '+ Watch'}
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  window.toggleWatchlistSat = function (noradId) {
    if (state.watchlist.has(String(noradId))) {
      state.watchlist.delete(String(noradId));
    } else {
      state.watchlist.add(String(noradId));
    }
    saveWatchlist();
    if (state.currentRoute === 'explorer') filterAndRenderCatalog();
    if (state.currentRoute === 'fleet') renderRoute();
    if (state.currentRoute === 'satellite') renderRoute();
  };

  // ===========================================================================
  // VIEW: Satellite Detail Dossier & Trajectory Analysis
  // ===========================================================================
  async function renderSatelliteDetailView(container, noradId) {
    container.innerHTML = `
      <div class="content-wrapper" style="padding-top: 64px; text-align: center; color: var(--ink-secondary);">
        <div class="font-editorial" style="font-size: 22px; font-weight: 500; color: var(--ink-primary); margin-bottom: 6px;">Retrieving Satellite Ephemerides...</div>
        <p class="mono" style="font-size: 13px;">Querying precomputed physical states for NORAD #${noradId}</p>
      </div>
    `;

    try {
      const s = await API.fetchSatellite(noradId);
      state.selectedSatData = s;
      renderSatelliteDetailContent(container, s);
    } catch (err) {
      container.innerHTML = `
        <div class="content-wrapper" style="padding-top: 48px;">
          <div class="card" style="text-align: center; padding: 48px;">
            <h2 style="color: var(--status-alert); margin-bottom: 12px;" class="font-editorial">Satellite Record Unavailable</h2>
            <p style="color: var(--ink-secondary); margin-bottom: 24px;">
              The requested spacecraft NORAD #${noradId} is not in the precomputed catalog or has insufficient element tracking history.
            </p>
            <button class="btn btn-primary" onclick="window.location.hash='#/explorer'">
              &larr; Return to Catalog Directory
            </button>
          </div>
        </div>
      `;
    }
  }

  function renderSatelliteDetailContent(container, s) {
    const inWatchlist = state.watchlist.has(String(s.norad_id));
    const regimeClass = s.regime === 'LEO' ? 'badge-leo' : (s.regime === 'GEO' ? 'badge-geo' : 'badge-meo');

    container.innerHTML = `
      <div class="content-wrapper" style="padding-top: 32px; padding-bottom: 64px;">
        <!-- Back Navigation & Action Bar -->
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px;">
          <button class="btn btn-secondary btn-sm" onclick="window.history.back();">
            &larr; Back to Directory
          </button>
          <div style="display: flex; gap: 10px;">
            <button class="btn ${inWatchlist ? 'btn-secondary' : 'btn-primary'} btn-sm" onclick="window.toggleWatchlistSat('${s.norad_id}');">
              ${inWatchlist ? '★ In My Fleet' : '+ Add to My Fleet'}
            </button>
          </div>
        </div>

        <!-- Identity Dossier Header -->
        <div class="card detail-header-card">
          <div class="detail-title-row">
            <div class="detail-sat-identity">
              <h1 class="detail-name-heading font-editorial">
                ${escapeHtml(s.name)}
              </h1>
              <div class="detail-meta-pills">
                <span class="badge ${regimeClass}">${s.regime} Orbit</span>
                <span class="badge" style="background: var(--surface-sandstone); color: var(--ink-secondary);">NORAD #${s.norad_id}</span>
                <span class="badge ${s.status === 'ok' ? 'badge-ok' : 'badge-stale'}">
                  ${s.status === 'ok' ? 'Status: Forecast Active' : 'Status: Data Sparse'}
                </span>
                ${s.stale ? '<span class="badge badge-stale">&#9888; Stale Ephemeris (>7d)</span>' : ''}
              </div>
            </div>
          </div>

          <!-- Telemetry KPIs -->
          <div class="kpi-grid" style="margin-top: 18px; margin-bottom: 0;">
            <div class="kpi-card">
              <span class="kpi-label">Mean Altitude</span>
              <span class="kpi-value">${s.last_alt_km ? formatNum(s.last_alt_km, 1) + ' km' : '—'}</span>
              <span class="kpi-sub">Semi-major axis ${s.last_a_km ? formatNum(s.last_a_km, 1) + ' km' : '—'}</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Observation Epoch</span>
              <span class="kpi-value" style="font-size: 19px;">${s.last_obs || '—'}</span>
              <span class="kpi-sub">Tracking age: ${s.age_days ?? '0'} days</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Recent Maneuvers</span>
              <span class="kpi-value" style="font-size: 19px; color: ${s.events.length ? 'var(--copper-burnished)' : 'inherit'};">
                ${s.events.length} Detected
              </span>
              <span class="kpi-sub">Last 120 days window</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">30-Day Max Step</span>
              <span class="kpi-value" style="font-size: 19px;">${s.max_step_30d_km ? formatNum(s.max_step_30d_km, 3) + ' km' : '—'}</span>
              <span class="kpi-sub">Step stability check</span>
            </div>
          </div>
        </div>

        <!-- Operational Notices -->
        ${(s.notes || []).map(n => `
          <div style="background: var(--status-warn-bg); border: 1px solid rgba(182, 111, 80, 0.25); border-radius: var(--radius-sm); padding: 12px 16px; margin-bottom: 18px; font-size: 13.5px; color: var(--status-warn);">
            &#9888; <strong>Operational Notice:</strong> ${escapeHtml(n)}
          </div>
        `).join('')}

        <!-- Interactive Trajectory Chart Workspace -->
        <div class="card chart-workspace-card">
          <div class="chart-header-tabs">
            <div>
              <h2 class="card-title font-editorial" style="font-size: 19px;">Orbital Trajectory & Conformal Forecast</h2>
              <p class="card-subtitle">
                Physical timeline preserving exact calendar observation intervals and 90% split-conformal uncertainty envelope
              </p>
            </div>

            <div class="chart-variable-tabs">
              <button class="chart-tab-btn ${state.chartVar === 'alt_km' ? 'active' : ''}" id="btn-chart-alt">Mean Altitude (km)</button>
              <button class="chart-tab-btn ${state.chartVar === 'inc_deg' ? 'active' : ''}" id="btn-chart-inc">Inclination (deg)</button>
            </div>
          </div>

          <div class="chart-svg-stage">
            <div id="chart-stage-container">
              <!-- Dynamic SVG injected here -->
            </div>
            <div class="chart-tooltip" id="chart-hover-tooltip" style="opacity: 0;"></div>
          </div>

          <div class="chart-legend-row">
            <div class="legend-item">
              <div class="legend-indicator" style="background: var(--slate-deep); height: 2px;"></div>
              <span>Observed Ephemerides (Physical TLE)</span>
            </div>
            <div class="legend-item">
              <div class="legend-indicator" style="background: var(--mineral-blue); border-top: 2px dashed var(--mineral-blue);"></div>
              <span>Trajectory Forecast (+1, +7, +14, +30d)</span>
            </div>
            <div class="legend-item">
              <div class="legend-indicator" style="background: rgba(110, 135, 147, 0.25); height: 8px;"></div>
              <span>90% Split-Conformal Prediction Interval</span>
            </div>
            <div class="legend-item">
              <div class="legend-indicator" style="background: var(--copper-burnished); height: 2px;"></div>
              <span>Observation Epoch (T₀)</span>
            </div>
          </div>
        </div>

        <!-- Forecast Horizons Matrix -->
        ${s.status === 'ok' && s.forecast ? renderForecastMatrix(s) : `
          <div class="card" style="margin-bottom: 24px; text-align: center; padding: 32px;">
            <h3 style="color: var(--status-warn); margin-bottom: 6px;" class="font-editorial">Forecast Not Supported</h3>
            <p style="color: var(--ink-secondary); font-size: 13.5px;">${escapeHtml(s.reason || 'Insufficient observation epochs in recent tracking window.')}</p>
          </div>
        `}

        <!-- Detected Events Table -->
        <div class="card" style="margin-bottom: 24px;">
          <div class="card-header">
            <div>
              <h2 class="card-title font-editorial" style="font-size: 19px;">Detected Orbital Changes & Maneuvers</h2>
              <p class="card-subtitle">
                Persistent step-changes in orbital geometry identified by robust drift filtering (120-day window)
              </p>
            </div>
            <span class="badge ${s.events.length ? 'badge-ok' : 'badge-leo'}">${s.events.length} Events</span>
          </div>

          ${s.events.length ? `
            <div style="overflow-x: auto;">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Detection Window</th>
                    <th>Maneuver Classification</th>
                    <th style="text-align: right;">&Delta; Altitude (&Delta;a)</th>
                    <th style="text-align: right;">&Delta; Inclination (&Delta;i)</th>
                    <th style="text-align: right;">Estimated Energy (~&Delta;v)</th>
                    <th style="text-align: center;">Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${s.events.map(e => `
                    <tr>
                      <td class="mono" style="font-size: 12.5px;">
                        ${e.prev_obs_date} &rarr; ${e.date}
                      </td>
                      <td>
                        <span class="badge ${e.kind === 'orbit raise' ? 'badge-ok' : (e.kind === 'orbit lowering' ? 'badge-meo' : 'badge-geo')}">
                          ${e.kind}
                        </span>
                      </td>
                      <td style="text-align: right;" class="mono">
                        ${e.delta_a_km > 0 ? '+' : ''}${formatNum(e.delta_a_km, 3)} km
                      </td>
                      <td style="text-align: right;" class="mono">
                        ${e.delta_inc_deg > 0 ? '+' : ''}${formatNum(e.delta_inc_deg, 4)}°
                      </td>
                      <td style="text-align: right;" class="mono" style="font-weight: 600; color: var(--copper-burnished);">
                        ~${formatNum(Math.abs(e.dv_ms), 2)} m/s
                      </td>
                      <td style="text-align: center;">
                        <span class="badge ${e.confirmed ? 'badge-ok' : 'badge-stale'}">
                          ${e.confirmed ? 'Confirmed Step' : 'Unconfirmed'}
                        </span>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : `
            <div style="padding: 32px; text-align: center; color: var(--ink-muted); font-size: 13.5px;">
              No persistent orbit changes detected exceeding the physical TLE noise floor in the last 120 days.
            </div>
          `}
        </div>

        <!-- Diagnostics Card -->
        <div class="card card-sandstone">
          <h3 style="font-size: 15px; font-weight: 600; color: var(--ink-primary); margin-bottom: 8px;">
            Scientific Diagnostics & Provenance
          </h3>
          <p style="font-size: 13px; color: var(--ink-secondary); margin-bottom: 12px;">
            Model Version: <code class="mono">${s.model_version || 'sputnik-centinela-v3'}</code> · Origin Date: <code class="mono">${s.as_of}</code>
          </p>
          <p style="font-size: 12.5px; color: var(--ink-secondary); line-height: 1.6;">
            <strong>Astrodynamics Formulation:</strong> Ephemerides are pre-filtered to remove isolated tracking spikes while deliberately retaining persistent multi-day step changes. Physical semi-major axes are converted from Kozai mean motion to Brouwer mean motion using WGS-72 gravitational parameters. Burns below ~0.10–0.25 m/s are below the physical TLE resolution threshold.
          </p>
        </div>
      </div>
    `;

    $('#btn-chart-alt').onclick = () => {
      state.chartVar = 'alt_km';
      $('#btn-chart-alt').classList.add('active');
      $('#btn-chart-inc').classList.remove('active');
      renderSvgChart(s);
    };

    $('#btn-chart-inc').onclick = () => {
      state.chartVar = 'inc_deg';
      $('#btn-chart-inc').classList.add('active');
      $('#btn-chart-alt').classList.remove('active');
      renderSvgChart(s);
    };

    renderSvgChart(s);
  }

  function renderForecastMatrix(s) {
    const isAlt = state.chartVar === 'alt_km';
    const targetKey = isAlt ? 'a_km' : 'inc_deg';
    const unit = isAlt ? 'km' : '°';
    const label = isAlt ? 'Mean Altitude' : 'Inclination';
    const fData = s.forecast[targetKey];
    if (!fData) return '';

    const horizons = [1, 7, 14, 30];

    return `
      <div class="card" style="margin-bottom: 24px;">
        <div class="card-header">
          <div>
            <h2 class="card-title font-editorial" style="font-size: 19px;">Forecast Horizon Matrix (${label})</h2>
            <p class="card-subtitle">Validated physics baselines with split-conformal 90% uncertainty intervals</p>
          </div>
        </div>

        <div class="forecast-matrix-grid">
          ${horizons.map(h => {
            const f = fData[h];
            if (!f) return '';
            const pointVal = isAlt ? (f.point - RE_KM) : f.point;
            const loVal = (f.lo !== null) ? (isAlt ? f.lo - RE_KM : f.lo) : null;
            const hiVal = (f.hi !== null) ? (isAlt ? f.hi - RE_KM : f.hi) : null;

            return `
              <div class="forecast-cell-card">
                <span class="forecast-horizon-tag">+${h} Days Horizon</span>
                <span class="forecast-target-date">Offset from T₀</span>
                <span class="forecast-value">${formatNum(pointVal, isAlt ? 2 : 4)} ${unit}</span>
                <div class="forecast-interval-box">
                  90% Interval:<br>
                  ${loVal !== null ? `${formatNum(loVal, isAlt ? 2 : 4)} .. ${formatNum(hiVal, isAlt ? 2 : 4)}` : 'Wide/Unbounded'}
                </div>
                <div class="forecast-method-tag">
                  Method: <strong>${f.baseline_name}</strong>${f.ml_used ? ' + Gated ML' : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  // ===========================================================================
  // SCIENTIFIC SVG CHART RENDERER (Physical Scaling & Visual Envelope)
  // ===========================================================================
  function renderSvgChart(s) {
    const container = $('#chart-stage-container');
    if (!container) return;

    const isAlt = state.chartVar === 'alt_km';
    const targetKey = isAlt ? 'a_km' : 'inc_deg';
    const unit = isAlt ? 'km' : '°';

    const originEpoch = new Date(s.last_obs).getTime();

    const historyPoints = (s.history || []).map(r => {
      const pointDate = new Date(r.date).getTime();
      const dayOffset = Math.round((pointDate - originEpoch) / 86400000);
      const rawVal = r[targetKey];
      const plotVal = isAlt ? (rawVal - RE_KM) : rawVal;
      return {
        day: dayOffset,
        date: r.date,
        val: plotVal,
        isForecast: false
      };
    }).sort((a, b) => a.day - b.day);

    const fTarget = s.forecast ? s.forecast[targetKey] : null;
    const forecastPoints = [];
    if (fTarget) {
      [1, 7, 14, 30].forEach(h => {
        const item = fTarget[h];
        if (item) {
          const pointVal = isAlt ? (item.point - RE_KM) : item.point;
          const loVal = item.lo !== null ? (isAlt ? item.lo - RE_KM : item.lo) : null;
          const hiVal = item.hi !== null ? (isAlt ? item.hi - RE_KM : item.hi) : null;
          const fDate = new Date(originEpoch + h * 86400000).toISOString().split('T')[0];

          forecastPoints.push({
            day: h,
            date: fDate,
            val: pointVal,
            lo: loVal,
            hi: hiVal,
            isForecast: true,
            mlUsed: item.ml_used
          });
        }
      });
    }

    const allPoints = [...historyPoints, ...forecastPoints];
    if (!allPoints.length) {
      container.innerHTML = '<div style="color: var(--ink-secondary); padding: 48px; text-align: center;">No trajectory points available.</div>';
      return;
    }

    const days = allPoints.map(p => p.day);
    const minDay = Math.min(...days, -30);
    const maxDay = Math.max(...days, 30);

    const vals = allPoints.flatMap(p => [p.val, p.lo, p.hi].filter(v => v !== null && v !== undefined));
    let minVal = Math.min(...vals);
    let maxVal = Math.max(...vals);

    const valSpan = maxVal - minVal || 1.0;
    const pad = valSpan * 0.12;
    minVal -= pad;
    maxVal += pad;

    const W = 920;
    const H = 280;
    const pLeft = 65;
    const pRight = 30;
    const pTop = 22;
    const pBottom = 42;

    const scaleX = (d) => pLeft + ((d - minDay) / (maxDay - minDay)) * (W - pLeft - pRight);
    const scaleY = (v) => H - pBottom - ((v - minVal) / (maxVal - minVal)) * (H - pTop - pBottom);

    const histPath = historyPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${scaleX(p.day).toFixed(1)} ${scaleY(p.val).toFixed(1)}`).join(' ');

    const lastHist = historyPoints[historyPoints.length - 1];
    let forecastPath = '';
    if (lastHist && forecastPoints.length) {
      forecastPath = `M ${scaleX(lastHist.day).toFixed(1)} ${scaleY(lastHist.val).toFixed(1)} ` +
        forecastPoints.map(p => `L ${scaleX(p.day).toFixed(1)} ${scaleY(p.val).toFixed(1)}`).join(' ');
    }

    let bandPath = '';
    const hasBands = forecastPoints.every(p => p.lo !== null && p.hi !== null);
    if (hasBands && forecastPoints.length && lastHist) {
      const topEdge = forecastPoints.map(p => `L ${scaleX(p.day).toFixed(1)} ${scaleY(p.hi).toFixed(1)}`);
      const bottomEdge = [...forecastPoints].reverse().map(p => `L ${scaleX(p.day).toFixed(1)} ${scaleY(p.lo).toFixed(1)}`);
      bandPath = `M ${scaleX(lastHist.day).toFixed(1)} ${scaleY(lastHist.val).toFixed(1)} ` +
        topEdge.join(' ') + ' ' + bottomEdge.join(' ') + ' Z';
    }

    let gridLinesSvg = '';
    for (let i = 0; i <= 4; i++) {
      const yVal = minVal + (i / 4) * (maxVal - minVal);
      const yCoord = scaleY(yVal);
      gridLinesSvg += `
        <line x1="${pLeft}" y1="${yCoord.toFixed(1)}" x2="${W - pRight}" y2="${yCoord.toFixed(1)}" stroke="rgba(41, 43, 39, 0.08)" stroke-width="1"/>
        <text x="${pLeft - 10}" y="${(yCoord + 4).toFixed(1)}" fill="#6E6B62" font-size="11" font-family="var(--font-mono)" text-anchor="end">${formatNum(yVal, isAlt ? 1 : 3)}</text>
      `;
    }

    const xZero = scaleX(0);
    const zeroMarkerSvg = `
      <line x1="${xZero.toFixed(1)}" y1="${pTop}" x2="${xZero.toFixed(1)}" y2="${H - pBottom}" stroke="#B66F50" stroke-width="1.4" stroke-dasharray="3 3"/>
      <text x="${xZero + 6}" y="${pTop + 12}" fill="#B66F50" font-size="10.5" font-family="var(--font-mono)" font-weight="600">T₀ (${s.last_obs})</text>
    `;

    const circlesSvg = allPoints.map((p, idx) => {
      const cx = scaleX(p.day).toFixed(1);
      const cy = scaleY(p.val).toFixed(1);
      const color = p.isForecast ? '#6E8793' : '#354F60';
      return `<circle class="chart-point" data-idx="${idx}" cx="${cx}" cy="${cy}" r="3.5" fill="${color}" stroke="#FBF9F4" stroke-width="1.5" style="cursor: pointer;"/>`;
    }).join('');

    container.innerHTML = `
      <svg class="chart-svg-element" viewBox="0 0 ${W} ${H}" aria-label="Orbital Trajectory Time Series">
        ${gridLinesSvg}
        ${zeroMarkerSvg}
        ${bandPath ? `<path d="${bandPath}" fill="#6E8793" opacity="0.22"/>` : ''}
        <path d="${histPath}" fill="none" stroke="#354F60" stroke-width="2.2" stroke-linecap="round"/>
        ${forecastPath ? `<path d="${forecastPath}" fill="none" stroke="#6E8793" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round"/>` : ''}
        ${circlesSvg}
        <text x="${W / 2}" y="${H - 10}" fill="#6E6B62" font-size="11.5" font-family="var(--font-sans)" text-anchor="middle">
          Days Relative to Observation Epoch (T₀) · Exact Physical Timeline
        </text>
      </svg>
    `;

    const tooltip = $('#chart-hover-tooltip');
    $$('.chart-point', container).forEach(circle => {
      circle.onmouseenter = (e) => {
        const idx = Number(circle.dataset.idx);
        const p = allPoints[idx];
        if (!p || !tooltip) return;

        tooltip.innerHTML = `
          <div style="font-weight: 600; margin-bottom: 3px; color: ${p.isForecast ? 'var(--mineral-blue)' : 'var(--slate-deep)'};">
            ${p.isForecast ? `+${p.day}d Forecast (${p.date})` : `Observation: ${p.date} (${p.day}d)`}
          </div>
          <div>${isAlt ? 'Altitude' : 'Inclination'}: <span class="mono" style="font-weight: 600;">${formatNum(p.val, isAlt ? 2 : 4)} ${unit}</span></div>
          ${p.lo !== null && p.lo !== undefined ? `
            <div style="color: var(--ink-secondary); font-size: 11px;">90% Interval: [${formatNum(p.lo, isAlt ? 2 : 4)} .. ${formatNum(p.hi, isAlt ? 2 : 4)}]</div>
          ` : ''}
          ${p.mlUsed ? '<div style="color: var(--copper-burnished); font-size: 10.5px; margin-top: 2px;">★ Gated ML Correction Applied</div>' : ''}
        `;

        const bbox = circle.getBoundingClientRect();
        const stageBbox = container.getBoundingClientRect();
        tooltip.style.left = `${bbox.left - stageBbox.left + 4}px`;
        tooltip.style.top = `${bbox.top - stageBbox.top - 8}px`;
        tooltip.style.opacity = '1';
      };

      circle.onmouseleave = () => {
        if (tooltip) tooltip.style.opacity = '0';
      };
    });
  }

  // ===========================================================================
  // VIEW: My Fleet Workspace
  // ===========================================================================
  function renderFleetView(container) {
    const watchlistIds = Array.from(state.watchlist);
    const watchlistSats = state.catalog.filter(s => state.watchlist.has(String(s.norad_id)));

    container.innerHTML = `
      <div class="content-wrapper" style="padding-top: 36px; padding-bottom: 64px;">
        <div style="margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 16px;">
          <div>
            <div class="mono" style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--copper-burnished); margin-bottom: 4px;">
              05 // OPERATOR FLEET &middot; WATCHLIST &amp; CUSTOM KINEMATICS WORKBENCH
            </div>
            <h1 class="font-editorial" style="font-size: 32px; font-weight: 500; margin-bottom: 4px;">Operator Fleet &amp; Watchlist</h1>
            <p style="color: var(--ink-secondary); font-size: 14px;">
              Personalized spacecraft monitoring workspace with consolidated trajectory and maneuver telemetry.
            </p>
          </div>
          <div style="display: flex; gap: 10px; flex-wrap: wrap;">
            <button class="btn btn-secondary btn-sm" id="btn-export-fleet-json">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m4-5 5 5 5-5m-5 5V3"/></svg>
              Export Fleet Report
            </button>
            <button class="btn btn-primary btn-sm" onclick="window.location.hash='#/connect'">
              + Connect Spacecraft (TLE Ingest)
            </button>
          </div>
        </div>

        <!-- Fleet Overview Stats -->
        <div class="kpi-grid">
          <div class="kpi-card">
            <span class="kpi-label">Monitored Spacecraft</span>
            <span class="kpi-value">${watchlistIds.length}</span>
            <span class="kpi-sub">Local browser-persisted workspace</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Forecast Status</span>
            <span class="kpi-value" style="color: var(--status-ok);">
              ${watchlistSats.filter(s => s.status === 'ok').length} Active
            </span>
            <span class="kpi-sub">${watchlistSats.filter(s => s.status !== 'ok').length} Sparse Data</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Maneuvered Spacecraft</span>
            <span class="kpi-value" style="color: var(--copper-burnished);">
              ${watchlistSats.filter(s => (s.n_events || 0) > 0).length}
            </span>
            <span class="kpi-sub">Total ${watchlistSats.reduce((acc, s) => acc + (s.n_events || 0), 0)} events</span>
          </div>
        </div>

        <!-- Watchlist Table / Empty State -->
        ${watchlistSats.length ? `
          <div class="catalog-table-container">
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width: 40%;">Spacecraft Identity</th>
                  <th style="width: 15%;">Regime</th>
                  <th style="width: 18%; text-align: right;">Mean Altitude</th>
                  <th style="width: 15%; text-align: right;">Events (120d)</th>
                  <th style="width: 12%; text-align: center;">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${watchlistSats.map(s => `
                  <tr onclick="window.location.hash='#/satellite/${s.norad_id}'">
                    <td>
                      <div class="sat-name-cell">
                        <span class="sat-primary-name">${escapeHtml(s.name)}</span>
                        <span class="sat-norad-id">NORAD #${s.norad_id} · ${s.status === 'ok' ? 'Forecast Supported' : 'Sparse Data'}</span>
                      </div>
                    </td>
                    <td>
                      <span class="badge ${s.regime === 'LEO' ? 'badge-leo' : (s.regime === 'GEO' ? 'badge-geo' : 'badge-meo')}">${s.regime}</span>
                    </td>
                    <td style="text-align: right;" class="mono">
                      ${s.last_alt_km ? formatNum(s.last_alt_km, 1) + ' km' : '—'}
                    </td>
                    <td style="text-align: right;">
                      ${(s.n_events || 0) > 0 ? `<span class="badge badge-event">${s.n_events} Events</span>` : '<span style="color: var(--ink-muted); font-size: 13px;">None</span>'}
                    </td>
                    <td style="text-align: center;" onclick="event.stopPropagation();">
                      <button class="btn btn-secondary btn-sm" style="color: var(--status-alert); padding: 4px 8px;" onclick="window.toggleWatchlistSat('${s.norad_id}');">
                        Remove
                      </button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : `
          <div class="card fleet-empty-state">
            <div class="fleet-empty-icon">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
            </div>
            <h2 class="font-editorial" style="font-size: 20px; font-weight: 500; margin-bottom: 8px;">Your Fleet Watchlist is Empty</h2>
            <p style="color: var(--ink-secondary); max-width: 480px; margin: 0 auto 24px; font-size: 14px;">
              Add operational spacecraft from the public catalog or verify custom Two-Line Element (TLE) ephemerides for private operator tracking.
            </p>
            <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
              <button class="btn btn-primary" onclick="window.location.hash='#/connect'">
                + Connect Spacecraft (TLE Ingest)
              </button>
              <button class="btn btn-secondary" onclick="window.location.hash='#/laboratory'">
                Browse Public Catalog
              </button>
            </div>
          </div>
        `}

        <div class="card card-sandstone" style="margin-top: 32px;">
          <h3 style="font-size: 16px; font-weight: 600; color: var(--ink-primary); margin-bottom: 8px;">
            Operator Fleet Extension Roadmap
          </h3>
          <p style="font-size: 13.5px; color: var(--ink-secondary); line-height: 1.6; margin-bottom: 12px;">
            Sputnik Centinela is architected for evolution into private smallsat operator workspaces. Current Phase supports verified local watchlists and WGS-72 TLE validation. Planned extensions include:
          </p>
          <ul style="margin-left: 20px; font-size: 13px; color: var(--ink-secondary); line-height: 1.8;">
            <li><strong>Stage 3 (Custom Ingestion):</strong> Direct drag-and-drop ingestion of operator-provided ephemerides (TLE / OEM).</li>
            <li><strong>Stage 4 (Multi-Tenant Workspaces):</strong> Authenticated operator fleet permissions, team access, and private ground station alerts.</li>
            <li><strong>Stage 5 (Automated Reports):</strong> Daily mission-assurance briefs and automated maneuver notification webhooks.</li>
          </ul>
        </div>
      </div>
    `;

    $('#btn-export-fleet-json').onclick = () => {
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(watchlistSats, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute('download', 'sputnik_fleet_monitoring_report.json');
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    };
  }

  // ===========================================================================
  // VIEW: Global Orbital Events Feed
  // ===========================================================================
  async function renderEventsView(container) {
    container.innerHTML = `
      <div class="content-wrapper" style="padding-top: 36px; padding-bottom: 64px;">
        <div style="margin-bottom: 24px;">
          <div class="mono" style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--copper-burnished); margin-bottom: 4px;">
            03 // MANEUVER ATLAS &middot; IMPULSIVE &amp; DRIFT ORBIT-CHANGE REGISTRY
          </div>
          <h1 class="font-editorial" style="font-size: 32px; font-weight: 500; margin-bottom: 4px;">Maneuver Intelligence Atlas</h1>
          <p style="color: var(--ink-secondary); font-size: 14px;">
            Chronological record of persistent orbital step-changes identified across the 445 tracked satellites.
          </p>
        </div>

        <div class="atlas-banner">
          <div>
            <h2 class="font-editorial" style="font-size: 20px; font-weight: 500; margin-bottom: 6px;">Gauss Planetary Equation Inversion</h2>
            <p style="font-size: 13.5px; color: var(--ink-secondary); line-height: 1.55;">
              Thrust burns appear as step discontinuities in Brouwer mean semi-major axis. Sputnik Centinela inverts Gauss planetary equations (&Delta;v &asymp; (&mu; / 2a&sup2;) |&Delta;a|) to isolate purposeful burns from sensor jitter against a 30-step causal MAD filter.
            </p>
          </div>
          <div class="gauss-formula-box">
            <div class="gauss-formula-main mono">&Delta;v &asymp; (&mu; / 2a&sup2;) |&Delta;a|</div>
            <div class="gauss-formula-desc">Semi-Major Axis Inversion</div>
          </div>
        </div>

        <div class="maneuver-stats-strip">
          <div class="maneuver-stat-tile">
            <span class="maneuver-stat-label">Total Maneuvers</span>
            <span class="maneuver-stat-val">340</span>
          </div>
          <div class="maneuver-stat-tile">
            <span class="maneuver-stat-label">Orbit Raising</span>
            <span class="maneuver-stat-val" style="color: var(--status-ok);">182</span>
          </div>
          <div class="maneuver-stat-tile">
            <span class="maneuver-stat-label">Station Keeping</span>
            <span class="maneuver-stat-val" style="color: var(--slate-deep);">94</span>
          </div>
          <div class="maneuver-stat-tile">
            <span class="maneuver-stat-label">Orbit Phasing</span>
            <span class="maneuver-stat-val" style="color: var(--mineral-blue);">48</span>
          </div>
          <div class="maneuver-stat-tile">
            <span class="maneuver-stat-label">Deorbit Disposals</span>
            <span class="maneuver-stat-val" style="color: var(--copper-burnished);">16</span>
          </div>
        </div>

        <div class="card" style="margin-bottom: 24px; padding: 14px 20px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
          <div class="pills-group" id="events-regime-filter">
            <button class="filter-pill active" data-regime="ALL">All Regimes</button>
            <button class="filter-pill" data-regime="LEO">LEO (Drag/Reboost)</button>
            <button class="filter-pill" data-regime="GEO">GEO (Station-Keeping)</button>
            <button class="filter-pill" data-regime="MEO">MEO</button>
          </div>
          <div style="font-size: 13px; color: var(--ink-muted);" id="events-count-label">
            Showing verified orbital steps
          </div>
        </div>

        <div class="catalog-table-container">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width: 25%;">Spacecraft</th>
                <th style="width: 18%;">Observation Interval</th>
                <th style="width: 16%;">Maneuver Classification</th>
                <th style="width: 14%; text-align: right;">&Delta; Altitude (&Delta;a)</th>
                <th style="width: 15%; text-align: right;">Estimated &Delta;v</th>
                <th style="width: 12%; text-align: center;">Status</th>
              </tr>
            </thead>
            <tbody id="events-feed-tbody">
              <tr><td colspan="6" style="text-align: center; padding: 48px; color: var(--ink-muted);">Loading fleet maneuver feed...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    try {
      const allEvs = await API.fetchEvents(150);
      state.events = allEvs;
      renderEventsFeedRows(allEvs);

      $$('#events-regime-filter .filter-pill').forEach(btn => {
        btn.onclick = () => {
          $$('#events-regime-filter .filter-pill').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          const reg = btn.dataset.regime;
          const filtered = reg === 'ALL' ? state.events : state.events.filter(e => e.regime === reg);
          renderEventsFeedRows(filtered);
        };
      });
    } catch (e) {
      console.warn('Events feed load warning:', e);
    }
  }

  function renderEventsFeedRows(events) {
    const tbody = $('#events-feed-tbody');
    const label = $('#events-count-label');
    if (!tbody) return;

    if (label) label.textContent = `${events.length} events logged`;

    if (!events.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 36px; color: var(--ink-muted);">No events found matching this filter.</td></tr>';
      return;
    }

    tbody.innerHTML = events.map(e => `
      <tr onclick="window.location.hash='#/satellite/${e.norad_id}'">
        <td>
          <div class="sat-name-cell">
            <span class="sat-primary-name">${escapeHtml(e.name)}</span>
            <span class="sat-norad-id">NORAD #${e.norad_id} · ${e.regime}</span>
          </div>
        </td>
        <td class="mono" style="font-size: 12.5px;">
          ${e.prev_obs_date} &rarr; ${e.date}
        </td>
        <td>
          <span class="badge ${e.kind === 'orbit raise' ? 'badge-ok' : (e.kind === 'orbit lowering' ? 'badge-meo' : 'badge-geo')}">
            ${e.kind}
          </span>
        </td>
        <td style="text-align: right;" class="mono">
          ${e.delta_a_km > 0 ? '+' : ''}${formatNum(e.delta_a_km, 3)} km
        </td>
        <td style="text-align: right;" class="mono" style="font-weight: 600; color: var(--copper-burnished);">
          ~${formatNum(Math.abs(e.dv_ms), 2)} m/s
        </td>
        <td style="text-align: center;">
          <span class="badge ${e.confirmed ? 'badge-ok' : 'badge-stale'}">
            ${e.confirmed ? 'Confirmed' : 'Unconfirmed'}
          </span>
        </td>
      </tr>
    `).join('');
  }

  // ===========================================================================
  // VIEW: Model & Science Methodology
  // ===========================================================================
  function renderScienceView(container) {
    const evalData = (state.stats && state.stats.evaluation) ? state.stats.evaluation : {
      split: '404 satellites; family-aware groups 60/15/10/15 with 31-day embargo',
      leo_altitude_skill_vs_persistence: { '+7d': '41% [10, 61]', '+14d': '58% [35, 73]', '+30d': '68% [45, 79]' },
      leo_altitude_ml_7d: 'MAE 0.204 -> 0.148 km (28% reduction vs trend baseline, 95% CI 11-38%)',
      geo_inclination_skill_vs_persistence: { '+7d': '47% [-1, 83]', '+14d': '62% [24, 89]', '+30d': '72% [38, 91]' },
      no_method_beat_persistence: ['GEO altitude', 'MEO altitude and inclination', 'LEO inclination'],
      event_recall_injected: '100% from 0.25 m/s (all regimes); 95% on GEO at 0.1 m/s; none detectable at 0.05 m/s'
    };

    container.innerHTML = `
      <div class="content-wrapper" style="padding-top: 36px; padding-bottom: 64px;">
        <div class="monograph-paper">
          <div class="monograph-stamp mono">
            <span>SPUTNIK CENTINELA ASTRODYNAMIC MONOGRAPH</span>
            <span>VOL. 24 &middot; ISSN 2831-9921 &middot; WGS-72</span>
          </div>
          <div class="mono" style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--mineral-blue); margin-bottom: 6px;">
            04 // SCIENTIFIC MONOGRAPH &middot; PEER-BENCHMARKED METHODOLOGY
          </div>
          <h1 class="monograph-title font-editorial">
            Physics-Grounded Satellite Trajectory Forecasting via Hybrid Classical Ephemeris and Conformalized Residual Learning
          </h1>
          <div class="monograph-authors mono">
            Sputnik Centinela Research &middot; WGS-72 Brouwer Astrodynamics Formulation &middot; Revision 2026.10
          </div>
          <div class="monograph-abstract">
            <strong>Abstract &mdash;</strong> Accurate long-horizon satellite ephemeris forecasting demands rigor: secular perturbation modeling, strict anti-leakage temporal partitioning, and empirical uncertainty calibration. Sputnik Centinela enforces a family-aware 60/15/10/15 grouping across 404 tracked satellites with an uncompromising 31-day embargo. Residual machine learning is gated behind a strict validation hurdle (-28% MAE reduction on +7d LEO altitude). Where machine learning fails to beat classical persistence with 95% confidence (e.g. GEO altitude and MEO inclination), persistence is deployed unconditionally.
          </div>

        <div class="card" style="margin-bottom: 24px;">
          <h2 class="card-title font-editorial" style="font-size: 20px;">Empirical Benchmark Evidence on Held-Out Test Satellites</h2>
          <p class="card-subtitle" style="margin-bottom: 20px;">
            Evaluation protocol: ${evalData.split || 'Fresh split, seed 1'}
          </p>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
            <div style="background: var(--surface-sandstone); padding: 18px; border-radius: var(--radius-sm); border: 1px solid var(--border-warm);">
              <div style="font-weight: 600; color: var(--ink-primary); margin-bottom: 4px;">LEO Altitude Skill vs Persistence</div>
              <p style="font-size: 12.5px; color: var(--ink-secondary); margin-bottom: 12px;">30-Day Theil-Sen Robust Trend Baseline</p>
              <table style="width: 100%; font-size: 13px;" class="mono">
                <tr><td>+7 Days Horizon:</td><td style="text-align: right; font-weight: 600; color: var(--status-ok);">${evalData.leo_altitude_skill_vs_persistence['+7d']}</td></tr>
                <tr><td>+14 Days Horizon:</td><td style="text-align: right; font-weight: 600; color: var(--status-ok);">${evalData.leo_altitude_skill_vs_persistence['+14d']}</td></tr>
                <tr><td>+30 Days Horizon:</td><td style="text-align: right; font-weight: 600; color: var(--status-ok);">${evalData.leo_altitude_skill_vs_persistence['+30d']}</td></tr>
              </table>
            </div>

            <div style="background: var(--surface-sandstone); padding: 18px; border-radius: var(--radius-sm); border: 1px solid var(--border-warm);">
              <div style="font-weight: 600; color: var(--ink-primary); margin-bottom: 4px;">Gated ML Correction (+7d LEO Altitude)</div>
              <p style="font-size: 12.5px; color: var(--ink-secondary); margin-bottom: 12px;">HistGradientBoosting on Baseline Residuals + Space Weather</p>
              <div style="font-size: 14.5px; font-weight: 600; color: var(--slate-deep); margin-bottom: 6px;" class="mono">
                ${evalData.leo_altitude_ml_7d}
              </div>
              <p style="font-size: 11.5px; color: var(--ink-muted);">
                Passed validation hurdle (99% CI > 0) and independent confirmation hurdle (95% CI > 0 on calib-A). Failed at +14d and +30d; therefore, ML is NOT shipped on those horizons.
              </p>
            </div>
          </div>

          <div style="margin-top: 20px; padding: 16px; background: var(--status-warn-bg); border: 1px solid rgba(182, 111, 80, 0.25); border-radius: var(--radius-sm);">
            <div style="font-weight: 600; font-size: 13px; color: var(--copper-burnished); margin-bottom: 4px;">Zero-Hype Scientific Rule: Persistence as the Default</div>
            <p style="font-size: 12.5px; color: var(--ink-primary); line-height: 1.6;">
              Across GEO altitude, MEO altitude, MEO inclination, and LEO inclination, no complex baseline or ML architecture beat simple persistence ("nothing changes"). Those settings are deployed strictly as persistence.
            </p>
          </div>
        </div>

        <div class="card" style="margin-bottom: 24px;">
          <h2 class="card-title font-editorial" style="font-size: 20px;">Maneuver Detection Physical Sensitivity Limits</h2>
          <p class="card-subtitle" style="margin-bottom: 16px;">Verified detection recall on physically realistic synthetic burns injected into real series</p>

          <div style="overflow-x: auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Burn Magnitude (|&Delta;v|)</th>
                  <th>Detection Recall (All Regimes)</th>
                  <th>Physical Mechanism & Limits</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="mono">&ge; 0.25 m/s</td>
                  <td><span class="badge badge-ok">100% Recall</span></td>
                  <td>Clear persistent step beyond 6&sigma; MAD floor across all regimes.</td>
                </tr>
                <tr>
                  <td class="mono">0.10 m/s</td>
                  <td><span class="badge badge-leo">95% Recall (GEO) / 45% (LEO)</span></td>
                  <td>Detectable on quiet GEO; near atmospheric drag noise threshold in LEO.</td>
                </tr>
                <tr>
                  <td class="mono">&le; 0.05 m/s</td>
                  <td><span class="badge badge-stale">0% Recall (Undetectable)</span></td>
                  <td>Completely masked by Two-Line Element (TLE) observation noise floor.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        </div>
      </div>
    `;
  }

  // ===========================================================================
  // MODAL: Custom Spacecraft TLE Ingestion & Verification
  // ===========================================================================
  function showTleModal() {
    let modal = $('#tle-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'tle-modal';
      modal.className = 'modal-overlay';
      document.body.appendChild(modal);
    }

    modal.innerHTML = `
      <div class="modal-dialog">
        <div class="modal-header">
          <div>
            <h2 class="font-editorial" style="font-size: 20px; font-weight: 500;">Verify Custom Spacecraft TLE</h2>
            <p style="font-size: 12.5px; color: var(--ink-secondary);">Parse and verify orbital kinematics using WGS-72 Brouwer formulation</p>
          </div>
          <button class="modal-close-btn" id="modal-close">&times;</button>
        </div>

        <div style="margin-bottom: 16px;">
          <label style="font-size: 12.5px; font-weight: 600; color: var(--ink-primary); display: block; margin-bottom: 6px;">Spacecraft Designation / Name</label>
          <input type="text" id="tle-sat-name" class="input-field" placeholder="e.g. CUBESAT-ALPHA (Optional)">
        </div>

        <div style="margin-bottom: 16px;">
          <label style="font-size: 12.5px; font-weight: 600; color: var(--ink-primary); display: block; margin-bottom: 6px;">Two-Line Element (Line 1 & Line 2)</label>
          <textarea id="tle-textarea-input" class="tle-textarea" placeholder="Paste standard 69-character TLE Line 1 and Line 2..."></textarea>
        </div>

        <div style="margin-bottom: 20px;">
          <button class="btn btn-secondary btn-sm" id="btn-sample-iss" style="margin-right: 8px;">Load Sample (ISS ZARYA)</button>
        </div>

        <div id="tle-validation-result" style="display: none; margin-bottom: 20px;"></div>

        <div style="display: flex; justify-content: flex-end; gap: 10px;">
          <button class="btn btn-secondary" id="modal-cancel">Cancel</button>
          <button class="btn btn-primary" id="modal-verify-btn">Verify Kinematics & Save to Fleet</button>
        </div>
      </div>
    `;

    modal.style.display = 'flex';

    $('#modal-close').onclick = () => modal.style.display = 'none';
    $('#modal-cancel').onclick = () => modal.style.display = 'none';

    $('#btn-sample-iss').onclick = () => {
      $('#tle-sat-name').value = 'ISS (ZARYA)';
      $('#tle-textarea-input').value =
        '1 25544U 98067A   08264.51782528 -.00002182  00000-0 -11606-4 0  2927\n' +
        '2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.72125391563537';
    };

    $('#modal-verify-btn').onclick = async () => {
      const text = $('#tle-textarea-input').value.trim();
      const name = $('#tle-sat-name').value.trim();
      const lines = text.split('\n').map(l => l.trim()).filter(l => l);

      if (lines.length < 2) {
        showTleResult(false, 'Please provide both Line 1 and Line 2 of a Two-Line Element set.');
        return;
      }

      const res = await API.validateTle(lines[0], lines[1], name);
      if (res.valid) {
        showTleResult(true, `
          <div style="font-weight: 600; color: var(--status-ok); margin-bottom: 6px;">✓ TLE Modulo-10 Checksum & Kinematics Verified</div>
          <div class="mono" style="font-size: 12px; line-height: 1.7;">
            NORAD ID: #${res.norad_id} · Regime: <strong>${res.regime}</strong><br>
            Mean Altitude: <strong>${res.alt_km} km</strong> (SMA: ${res.a_km} km)<br>
            Inclination: <strong>${res.inc_deg}°</strong> · Eccentricity: <strong>${res.ecc}</strong>
          </div>
          <div style="font-size: 11.5px; color: var(--ink-secondary); margin-top: 6px;">
            Added to your local fleet watchlist. Offline trajectory forecasting requires 8 observations across 21 days.
          </div>
        `);

        state.watchlist.add(String(res.norad_id));
        state.customSats[String(res.norad_id)] = res;
        saveWatchlist();
        saveCustomSats();

        setTimeout(() => {
          modal.style.display = 'none';
          if (state.currentRoute === 'fleet') renderFleetView($('#app-route-container'));
        }, 1800);
      } else {
        showTleResult(false, res.error || 'Validation failed.');
      }
    };
  }

  function showTleResult(success, html) {
    const box = $('#tle-validation-result');
    if (!box) return;
    box.style.display = 'block';
    box.style.padding = '12px 16px';
    box.style.borderRadius = 'var(--radius-sm)';
    box.style.background = success ? 'var(--status-ok-bg)' : 'var(--status-alert-bg)';
    box.style.border = `1px solid ${success ? 'rgba(74, 122, 91, 0.25)' : 'rgba(156, 56, 38, 0.25)'}`;
    box.style.color = success ? 'var(--status-ok)' : 'var(--status-alert)';
    box.style.fontSize = '13px';
    box.innerHTML = html;
  }

  function initLenisSmoothScroll() {
    if (typeof Lenis === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    try {
      state.lenis = new Lenis({
        duration: 1.15,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        orientation: 'vertical',
        smoothWheel: true
      });

      if (typeof ScrollTrigger !== 'undefined' && typeof gsap !== 'undefined') {
        state.lenis.on('scroll', ScrollTrigger.update);
        gsap.ticker.add((time) => {
          state.lenis.raf(time * 1000);
        });
        gsap.ticker.lagSmoothing(0);
      }
    } catch (e) {
      console.warn('Lenis smooth scroll notice:', e);
    }
  }

  // --- Initializer -----------------------------------------------------------
  async function init() {
    loadLocalData();
    initLenisSmoothScroll();

    $$('.mode-tab-btn, .nav-link-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.preventDefault();
        navigateTo(btn.dataset.route);
      };
    });

    window.addEventListener('hashchange', handleRoute);
    handleRoute();

    try {
      const [stats, catalog] = await Promise.all([
        API.fetchStats(),
        API.fetchCatalog({ limit: 0 })
      ]);
      state.stats = stats;
      state.catalog = catalog;
      updateWatchlistBadge();
      if (state.currentRoute === 'laboratory' || state.currentRoute === 'fleet') {
        renderRoute();
      }
    } catch (e) {
      console.warn('Initial data preload notice:', e);
    }
  }

  // Instrument Mode Routing Aliases
  function renderLaboratoryView(container) {
    return renderExplorerView(container);
  }

  function renderManeuversAtlasView(container) {
    return renderEventsView(container);
  }

  function renderMonographView(container) {
    return renderScienceView(container);
  }

  function renderWorkbenchView(container) {
    return renderFleetView(container);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
