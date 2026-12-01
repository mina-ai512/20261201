class FloatingSceneManager { // 定義管理整個 Three.js 3D 場景的類別
  constructor() { // 建構函式，初始化各項屬性
    this.viewSize = 38; // 視角縮放基準數值，滾輪改變它即可縮放畫面
    this.minViewSize = 18; // 允許縮放的最小 viewSize 上限（最近距離）
    this.maxViewSize = 75; // 允許縮放的最大 viewSize 下限（最遠距離）

    this.camYaw = Math.PI / 4; // 攝影機水平旋轉角度（預設 45 度，右上方斜角）
    this.camPitchDeg = 42; // 攝影機俯視仰角（度數，範圍限制在 15° 到 90°）
    this.targetPitchDeg = 42; // 目標俯視仰角，讓滑鼠上下移動時平滑過渡
    this.isDragging = false; // 記錄滑鼠左鍵是否正在按住拖曳
    this.lastMouseX = 0; // 記錄上一幀滑鼠 X 座標以計算水平拖曳量

    this.camTarget = new THREE.Vector3(0, 1.5, 0); // 攝影機注視的場景中心目標點
    this.scene = null; // Three.js 場景物件
    this.camera = null; // Three.js 透視攝影機物件
    this.renderer = null; // Three.js WebGL 渲染器物件
    this.waterMesh = null; // 淡藍色水面網格物件
    this.platforms = []; // 儲存三塊方形平台資訊的陣列
    this.agents = []; // 儲存走路與騎腳踏車路人的陣列
    this.elapsedTime = 0; // 累積經過時間（秒），用於波浪與動畫
  } // 建構函式結束

  init(w = window.innerWidth, h = window.innerHeight) { // 初始化場景、攝影機、燈光、水面、平台、橋樑、物件與路人
    this.scene = new THREE.Scene(); // 建立 Three.js 場景
    this.scene.background = new THREE.Color(0xb8dcf2); // 降低天空亮度，改為柔和晴空藍避免過曝
    this.scene.fog = new THREE.FogExp2(0xb8dcf2, 0.0075); // 加入相匹配的晴空藍霧氣

    const aspect = w / Math.max(1, h); // 計算目前畫布寬高比
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.5, 300); // 建立透視攝影機
    this.applyCameraTransform(); // 依據初始角度與 viewSize 設定攝影機位置

    this.renderer = new THREE.WebGLRenderer({ antialias: true }); // 建立抗鋸齒 WebGL 渲染器
    this.renderer.setSize(w, h); // 設定渲染器像素尺寸
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); // 限制最高像素比以兼顧畫質與效能
    this.renderer.shadowMap.enabled = true; // 啟用陰影貼圖功能
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; // 設定柔和陰影演算法
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; // 使用電影級色調映射抑制高光過曝
    this.renderer.toneMappingExposure = 0.9; // 適度降低整體曝光度

    const glCanvas = this.renderer.domElement; // 取得 Three.js 的 canvas 元素
    glCanvas.style.position = 'fixed'; // 固定填滿整個視窗
    glCanvas.style.top = '0'; // 對齊頂部
    glCanvas.style.left = '0'; // 對齊左側
    glCanvas.style.zIndex = '0'; // 放在 p5 畫布下方
    glCanvas.style.display = 'block'; // 消除預設行內間隙
    document.body.appendChild(glCanvas); // 將 Three.js 畫布加入網頁

    this.setupLights(); // 建立環境光與具柔和陰影的平行光
    this.createWater(); // 建立水面
    this.createPlatforms(); // 建立三塊方形平台（含黃黑斜條紋側面）
    this.createBridges(); // 建立連接平台的黃色欄杆橋樑
    this.populateProps(); // 在平台上擺放低多邊形樹、長椅與路燈
    this.createAgents(); // 建立可在節點間移動的行人與騎腳踏車路人
  } // init 函式結束

  setupLights() { // 設定場景光源與柔和陰影參數（降低強度避免畫面泛白）
    const hemiLight = new THREE.HemisphereLight(0xdceefa, 0x4f7ca6, 0.52); // 降低半球光強度保留暗部層次
    hemiLight.position.set(0, 50, 0); // 將半球光放在場景上方
    this.scene.add(hemiLight); // 將半球光加入場景

    const dirLight = new THREE.DirectionalLight(0xfff4dc, 0.78); // 降低主太陽光強度避免平台與水面過曝
    dirLight.position.set(28, 42, 24); // 從右上方斜照下來，配合斜俯視構圖
    dirLight.castShadow = true; // 啟用此光源投射陰影
    dirLight.shadow.mapSize.width = 2048; // 提高陰影貼圖寬度解析度讓邊緣更柔和
    dirLight.shadow.mapSize.height = 2048; // 提高陰影貼圖高度解析度讓邊緣更柔和
    dirLight.shadow.camera.near = 5; // 設定陰影攝影機近裁切面
    dirLight.shadow.camera.far = 120; // 設定陰影攝影機遠裁切面
    const d = 34; // 定義陰影正交投射範圍半徑
    dirLight.shadow.camera.left = -d; // 設定陰影左邊界
    dirLight.shadow.camera.right = d; // 設定陰影右邊界
    dirLight.shadow.camera.top = d; // 設定陰影上邊界
    dirLight.shadow.camera.bottom = -d; // 設定陰影下邊界
    dirLight.shadow.bias = -0.0005; // 微調陰影偏移避免自我遮蔽條紋（shadow acne）
    dirLight.shadow.radius = 4; // 增加陰影模糊半徑營造柔和陰影效果
    this.scene.add(dirLight); // 將方向光加入場景
  } // setupLights 函式結束

  createWater() { // 建立蔚藍色水面網格
    const waterGeo = new THREE.PlaneGeometry(240, 240, 48, 48); // 建立大型水面平面幾何體並細分網格
    waterGeo.rotateX(-Math.PI / 2); // 將平面旋轉為水平面朝上
    const waterMat = new THREE.MeshStandardMaterial({ // 建立標準材質表現水面質感
      color: 0x5bb2df, // 加深為沉穩的蔚藍色避免反光刺眼
      roughness: 0.45, // 提高粗糙度減少過度鏡面高光
      metalness: 0.05 // 降低金屬感
    }); // 水面材質建立完成
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat); // 建立水面網格物件
    this.waterMesh.position.y = -1.2; // 將水面放在平台底部下方形成漂浮感
    this.waterMesh.receiveShadow = true; // 允許水面接收其他物體投射的陰影
    this.scene.add(this.waterMesh); // 將水面加入場景
  } // createWater 函式結束

  createHazardStripeTexture() { // 動態產生黃黑斜條紋 CanvasTexture
    const canvas = document.createElement('canvas'); // 建立離線 2D canvas 元素
    canvas.width = 256; // 設定紋理寬度
    canvas.height = 64; // 設定紋理高度
    const ctx = canvas.getContext('2d'); // 取得 2D 繪圖環境
    ctx.fillStyle = '#e5b312'; // 設定飽和度適中的警戒黃色底色
    ctx.fillRect(0, 0, canvas.width, canvas.height); // 填滿整個紋理矩形
    ctx.fillStyle = '#22252a'; // 設定深黑色條紋顏色
    const stripeWidth = 16; // 設定單一斜條紋寬度
    for (let x = -canvas.height; x < canvas.width + canvas.height; x += stripeWidth * 2) { // 迴圈繪製斜向黑條紋
      ctx.beginPath(); // 開始新的路徑
      ctx.moveTo(x, 0); // 左上起點
      ctx.lineTo(x + stripeWidth, 0); // 右上點
      ctx.lineTo(x + stripeWidth - canvas.height, canvas.height); // 右下點（往左傾斜）
      ctx.lineTo(x - canvas.height, canvas.height); // 左下點
      ctx.closePath(); // 封閉多邊形路徑
      ctx.fill(); // 填滿黑色斜條紋
    } // 斜條紋繪製迴圈結束
    const tex = new THREE.CanvasTexture(canvas); // 將 canvas 轉換為 Three.js 紋理
    tex.wrapS = THREE.RepeatWrapping; // 設定水平方向重複貼圖
    tex.wrapT = THREE.RepeatWrapping; // 設定垂直方向重複貼圖
    tex.repeat.set(3, 1); // 調整重複次數讓斜條紋疏密適中
    return tex; // 回傳黃黑斜條紋紋理
  } // createHazardStripeTexture 函式結束

  createPlatforms() { // 建立三塊漂浮的方形平台
    const hazardTex = this.createHazardStripeTexture(); // 取得黃黑斜條紋側邊紋理
    const topMat = new THREE.MeshStandardMaterial({ color: 0xd2c4a6, roughness: 0.88 }); // 平台頂面調為溫暖沙岩米色，避免亮光過曝
    const sideMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.65 }); // 平台側面黃黑斜條紋材質
    const platformSpecs = [ // 定義三塊方形平台的位置與尺寸
      { name: 'left', x: -12, z: 4, size: 12, height: 1.6 }, // 左側平台
      { name: 'center', x: 2, z: -6, size: 13, height: 1.6 }, // 中央偏後平台
      { name: 'right', x: 14, z: 6, size: 11, height: 1.6 } // 右側平台
    ]; // 平台規格陣列結束

    platformSpecs.forEach((spec) => { // 逐一建立三塊方形平台
      const group = new THREE.Group(); // 建立單一平台的群組容器
      group.position.set(spec.x, 0, spec.z); // 設定平台中心位置
      const geo = new THREE.BoxGeometry(spec.size, spec.height, spec.size); // 建立方形平台方塊幾何體
      const materials = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]; // 指定六個面材質（上下左右前後為斜條紋，頂面為沙岩米色）
      const mesh = new THREE.Mesh(geo, materials); // 建立平台網格
      mesh.castShadow = true; // 平台本體投射陰影
      mesh.receiveShadow = true; // 平台頂面接收樹、長椅與路人的柔和陰影
      group.add(mesh); // 將平台方塊加入群組
      this.scene.add(group); // 將平台群組加入場景
      this.platforms.push({ // 記錄平台資料供後續擺放與路徑使用
        ...spec, // 展開原有屬性
        topY: spec.height * 0.5, // 計算平台頂面高度 Y 座標
        group // 儲存群組參考
      }); // 推入 platforms 陣列
    }); // 迴圈結束
  } // createPlatforms 函式結束

  createBridgeBetween(pA, pB, widthBridge = 3.2) { // 在兩塊平台之間建立帶黃色欄杆的橋樑
    const yTop = pA.topY; // 取得橋面高度（對齊平台頂面）
    const start = new THREE.Vector3(pA.x, yTop, pA.z); // 橋樑起點（平台 A 中心）
    const end = new THREE.Vector3(pB.x, yTop, pB.z); // 橋樑終點（平台 B 中心）
    const diff = new THREE.Vector3().subVectors(end, start); // 計算起點到終點的向量差
    const fullDist = diff.length(); // 計算兩平台中心距離
    const trim = 3.6; // 內縮距離使橋樑穩固搭接在兩塊方形平台邊緣內側
    const bridgeLen = Math.max(2, fullDist - trim * 2); // 計算實際橋身長度
    const dir = diff.clone().normalize(); // 計算單位方向向量
    const mid = start.clone().addScaledVector(dir, fullDist * 0.5); // 計算橋樑中心點座標

    const bridgeGroup = new THREE.Group(); // 建立橋樑群組
    bridgeGroup.position.copy(mid); // 移動橋樑群組至中點
    const angleY = Math.atan2(dir.x, dir.z); // 計算橋樑繞 Y 軸旋轉角度
    bridgeGroup.rotation.y = angleY; // 套用旋轉使橋樑對齊兩平台

    const deckGeo = new THREE.BoxGeometry(widthBridge, 0.35, bridgeLen); // 建立橋面木板方塊幾何體
    const deckMat = new THREE.MeshStandardMaterial({ color: 0xb0844e, roughness: 0.8 }); // 建立深木色橋面材質
    const deckMesh = new THREE.Mesh(deckGeo, deckMat); // 建立橋面網格
    deckMesh.position.y = -0.15; // 讓橋面上表面精準對齊 yTop
    deckMesh.castShadow = true; // 橋面投射陰影
    deckMesh.receiveShadow = true; // 橋面接收陰影
    bridgeGroup.add(deckMesh); // 將橋面加入橋樑群組

    const railYellowMat = new THREE.MeshStandardMaterial({ color: 0xefc014, roughness: 0.5 }); // 建立飽滿的黃色欄杆材質
    const railHeight = 1.05; // 設定欄杆高度
    const halfW = widthBridge * 0.5 - 0.15; // 計算左右欄杆 X 偏移量
    const postCount = Math.max(2, Math.floor(bridgeLen / 2.2) + 1); // 依據橋長決定欄杆立柱數量

    [-halfW, halfW].forEach((sideX) => { // 分別建立橋樑左側與右側黃色欄杆
      for (let i = 0; i < postCount; i++) { // 沿橋長擺放垂直圓柱欄杆柱
        const t = postCount === 1 ? 0.5 : i / (postCount - 1); // 計算沿橋長的比例位置（0 到 1）
        const zPos = -bridgeLen * 0.5 + t * bridgeLen; // 計算立柱局部 Z 座標
        const postGeo = new THREE.CylinderGeometry(0.08, 0.08, railHeight, 8); // 建立低多邊形圓柱欄杆柱
        const postMesh = new THREE.Mesh(postGeo, railYellowMat); // 建立立柱網格
        postMesh.position.set(sideX, railHeight * 0.5, zPos); // 設定立柱位置
        postMesh.castShadow = true; // 立柱投射陰影
        postMesh.receiveShadow = true; // 立柱接收陰影
        bridgeGroup.add(postMesh); // 將立柱加入橋樑群組
      } // 立柱迴圈結束

      const topBarGeo = new THREE.BoxGeometry(0.12, 0.12, bridgeLen); // 建立頂部橫桿方塊幾何體
      const topBarMesh = new THREE.Mesh(topBarGeo, railYellowMat); // 建立頂部黃色橫桿網格
      topBarMesh.position.set(sideX, railHeight, 0); // 設定頂部橫桿位置
      topBarMesh.castShadow = true; // 頂部橫桿投射陰影
      bridgeGroup.add(topBarMesh); // 將頂部橫桿加入橋樑群組

      const midBarGeo = new THREE.BoxGeometry(0.1, 0.1, bridgeLen); // 建立中段橫桿方塊幾何體
      const midBarMesh = new THREE.Mesh(midBarGeo, railYellowMat); // 建立中段黃色橫桿網格
      midBarMesh.position.set(sideX, railHeight * 0.52, 0); // 設定中段橫桿位置
      midBarMesh.castShadow = true; // 中段橫桿投射陰影
      bridgeGroup.add(midBarMesh); // 將中段橫桿加入橋樑群組
    }); // 左右欄杆迴圈結束

    this.scene.add(bridgeGroup); // 將完整橋樑加入場景
  } // createBridgeBetween 函式結束

  createBridges() { // 連接三塊方形平台形成連通動線
    const [pLeft, pCenter, pRight] = this.platforms; // 解構取得左、中、右三塊平台
    this.createBridgeBetween(pLeft, pCenter, 3.2); // 連接左側平台與中央平台
    this.createBridgeBetween(pCenter, pRight, 3.2); // 連接中央平台與右側平台
    this.createBridgeBetween(pLeft, pRight, 3.0); // 連接左側平台與右側平台形成環狀動線
  } // createBridges 函式結束

  createLowPolyTree(x, y, z, scale = 1, usePurple = false) { // 用圓柱樹幹＋三顆大小不同多面體球拼出低多邊形樹
    const treeGroup = new THREE.Group(); // 建立單棵樹的群組
    treeGroup.position.set(x, y, z); // 設定樹在平台上的位置
    treeGroup.scale.setScalar(scale); // 設定整體縮放比例

    const trunkHeight = 2.2; // 設定圓柱樹幹高度
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, trunkHeight, 7); // 建立低多邊形圓柱樹幹幾何體
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4427, roughness: 0.9 }); // 建立樹幹咖啡色材質
    const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat); // 建立樹幹網格
    trunkMesh.position.y = trunkHeight * 0.5; // 將樹幹底部對齊 y = 0
    trunkMesh.castShadow = true; // 樹幹投射柔和陰影
    trunkMesh.receiveShadow = true; // 樹幹接收陰影
    treeGroup.add(trunkMesh); // 將樹幹加入樹群組

    const foliageMat = new THREE.MeshStandardMaterial({ // 依據參數決定使用綠色或紫色樹冠材質
      color: usePurple ? 0x8659e8 : 0x3f9142, // 濃郁紫色多面球體或森林綠多面球體
      roughness: 0.8, // 設定樹冠粗糙度
      flatShading: true // 啟用平面著色強化低多邊形切面感
    }); // 樹冠材質建立完成

    const crownSpecs = [ // 定義三顆大小不同的多面體球樹冠位置與半徑
      { r: 1.35, ox: 0, oy: 2.75, oz: 0 }, // 主樹冠（最大球體）
      { r: 0.95, ox: 0.85, oy: 2.35, oz: 0.45 }, // 右側次樹冠（中型球體）
      { r: 0.75, ox: -0.75, oy: 2.25, oz: -0.5 } // 左後側小樹冠（較小球體）
    ]; // 三顆樹冠規格結束

    crownSpecs.forEach((c) => { // 逐一建立三顆低多邊形球體樹冠
      const sphereGeo = new THREE.IcosahedronGeometry(c.r, 1); // 建立低多邊形二十面體球（細節度 1）
      const sphereMesh = new THREE.Mesh(sphereGeo, foliageMat); // 建立樹冠球體網格
      sphereMesh.position.set(c.ox, c.oy, c.oz); // 設定相對於樹的偏移座標
      sphereMesh.castShadow = true; // 樹冠投射柔和陰影
      sphereMesh.receiveShadow = true; // 樹冠接收陰影
      treeGroup.add(sphereMesh); // 將樹冠球加入樹群組
    }); // 樹冠迴圈結束

    this.scene.add(treeGroup); // 將低多邊形樹加入場景
  } // createLowPolyTree 函式結束

  createBench(x, y, z, rotY = 0) { // 用方方塊拼出低多邊形長椅
    const benchGroup = new THREE.Group(); // 建立長椅群組
    benchGroup.position.set(x, y, z); // 設定長椅位置
    benchGroup.rotation.y = rotY; // 設定長椅朝向

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x9e632c, roughness: 0.75 }); // 長椅木條材質
    const legMat = new THREE.MeshStandardMaterial({ color: 0x2e3440, roughness: 0.65 }); // 長椅支架深色材質

    const seatGeo = new THREE.BoxGeometry(2.2, 0.16, 0.75); // 座墊方塊幾何體
    const seatMesh = new THREE.Mesh(seatGeo, woodMat); // 建立座墊網格
    seatMesh.position.set(0, 0.55, 0); // 設定座墊高度
    seatMesh.castShadow = true; // 座墊投射陰影
    seatMesh.receiveShadow = true; // 座墊接收陰影
    benchGroup.add(seatMesh); // 加入長椅群組

    const backGeo = new THREE.BoxGeometry(2.2, 0.55, 0.14); // 椅背方塊幾何體
    const backMesh = new THREE.Mesh(backGeo, woodMat); // 建立椅背網格
    backMesh.position.set(0, 0.95, -0.3); // 設定椅背位置並略微靠後
    backMesh.rotation.x = -0.15; // 椅背微微後傾增加舒適感
    backMesh.castShadow = true; // 椅背投射陰影
    backMesh.receiveShadow = true; // 椅背接收陰影
    benchGroup.add(backMesh); // 加入長椅群組

    [-0.85, 0.85].forEach((lx) => { // 建立左右兩組長椅方塊支架
      const legGeo = new THREE.BoxGeometry(0.14, 0.55, 0.7); // 椅腳方塊幾何體
      const legMesh = new THREE.Mesh(legGeo, legMat); // 建立椅腳網格
      legMesh.position.set(lx, 0.275, 0.02); // 設定椅腳接地位置
      legMesh.castShadow = true; // 椅腳投射陰影
      legMesh.receiveShadow = true; // 椅腳接收陰影
      benchGroup.add(legMesh); // 加入長椅群組
    }); // 椅腳迴圈結束

    this.scene.add(benchGroup); // 將長椅加入場景
  } // createBench 函式結束

  createStreetLight(x, y, z) { // 用圓柱、方方塊與球拼出低多邊形路燈
    const lampGroup = new THREE.Group(); // 建立路燈群組
    lampGroup.position.set(x, y, z); // 設定路燈位置

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.55 }); // 燈柱深灰金屬材質
    const bulbMat = new THREE.MeshStandardMaterial({ // 燈罩發光球體材質
      color: 0xffe885, // 暖黃燈光色
      emissive: 0xf4b942, // 暖黃自發光色
      emissiveIntensity: 0.35, // 適度發光亮度避免過白
      roughness: 0.35 // 光滑表面
    }); // 燈球材質建立完成

    const baseGeo = new THREE.BoxGeometry(0.65, 0.25, 0.65); // 底座方塊幾何體
    const baseMesh = new THREE.Mesh(baseGeo, poleMat); // 建立路燈底座網格
    baseMesh.position.y = 0.125; // 對齊地面
    baseMesh.castShadow = true; // 底座投射陰影
    baseMesh.receiveShadow = true; // 底座接收陰影
    lampGroup.add(baseMesh); // 加入路燈群組

    const poleHeight = 3.6; // 設定圓柱燈柱高度
    const poleGeo = new THREE.CylinderGeometry(0.1, 0.14, poleHeight, 8); // 建立低多邊形圓柱燈柱
    const poleMesh = new THREE.Mesh(poleGeo, poleMat); // 建立燈柱網格
    poleMesh.position.y = 0.25 + poleHeight * 0.5; // 設定燈柱高度
    poleMesh.castShadow = true; // 燈柱投射陰影
    poleMesh.receiveShadow = true; // 燈柱接收陰影
    lampGroup.add(poleMesh); // 加入路燈群組

    const capGeo = new THREE.BoxGeometry(0.6, 0.14, 0.6); // 燈罩頂蓋方塊幾何體
    const capMesh = new THREE.Mesh(capGeo, poleMat); // 建立燈罩頂蓋網格
    capMesh.position.y = 0.25 + poleHeight + 0.28; // 放在燈球上方
    capMesh.castShadow = true; // 頂蓋投射陰影
    lampGroup.add(capMesh); // 加入路燈群組

    const bulbGeo = new THREE.SphereGeometry(0.28, 10, 8); // 建立低多邊形發光球體
    const bulbMesh = new THREE.Mesh(bulbGeo, bulbMat); // 建立燈球網格
    bulbMesh.position.y = 0.25 + poleHeight + 0.08; // 放在燈柱頂端下方
    bulbMesh.castShadow = true; // 燈球投射陰影
    lampGroup.add(bulbMesh); // 加入路燈群組

    this.scene.add(lampGroup); // 將路燈加入場景
  } // createStreetLight 函式結束

  populateProps() { // 在三塊方形平台上配置樹、長椅與路燈（避開中央通行通道）
    const [pLeft, pCenter, pRight] = this.platforms; // 取得三塊平台

    this.createLowPolyTree(pLeft.x - 3.8, pLeft.topY, pLeft.z - 3.6, 1.05, false); // 左平台綠色低多邊形樹
    this.createLowPolyTree(pLeft.x + 3.6, pLeft.topY, pLeft.z - 3.8, 0.9, true); // 左平台紫色多面球體樹
    this.createLowPolyTree(pLeft.x - 3.6, pLeft.topY, pLeft.z + 3.8, 0.85, false); // 左平台綠色低多邊形樹
    this.createBench(pLeft.x - 3.8, pLeft.topY, pLeft.z + 0.2, Math.PI / 2); // 左平台長椅
    this.createStreetLight(pLeft.x + 3.8, pLeft.topY, pLeft.z + 3.6); // 左平台路燈

    this.createLowPolyTree(pCenter.x - 4.2, pCenter.topY, pCenter.z - 4.0, 1.15, true); // 中平台紫色多面球體樹
    this.createLowPolyTree(pCenter.x + 4.2, pCenter.topY, pCenter.z - 3.8, 0.95, false); // 中平台綠色低多邊形樹
    this.createBench(pCenter.x - 3.8, pCenter.topY, pCenter.z + 3.6, 0.4); // 中平台長椅
    this.createStreetLight(pCenter.x + 4.0, pCenter.topY, pCenter.z + 3.6); // 中平台路燈

    this.createLowPolyTree(pRight.x - 3.5, pRight.topY, pRight.z - 3.5, 1.0, false); // 右平台綠色低多邊形樹
    this.createLowPolyTree(pRight.x + 3.5, pRight.topY, pRight.z - 3.4, 1.08, true); // 右平台紫色多面球體樹
    this.createLowPolyTree(pRight.x + 3.4, pRight.topY, pRight.z + 3.5, 0.88, false); // 右平台綠色低多邊形樹
    this.createBench(pRight.x - 3.5, pRight.topY, pRight.z + 3.2, -0.5); // 右平台長椅
    this.createStreetLight(pRight.x, pRight.topY, pRight.z - 3.8); // 右平台路燈
  } // populateProps 函式結束

  // 輔助函式：用圓柱體 + 上下半球組合出原生相容的「膠囊體」網格（總高度為 totalHeight，半徑為 radius）
  createCapsuleMesh(radius, totalHeight, material, radialSegs = 12) {
    const group = new THREE.Group();
    const cylHeight = Math.max(0.01, totalHeight - radius * 2);

    const cylGeo = new THREE.CylinderGeometry(radius, radius, cylHeight, radialSegs);
    const cylMesh = new THREE.Mesh(cylGeo, material);
    cylMesh.castShadow = true;
    cylMesh.receiveShadow = true;
    group.add(cylMesh);

    const capGeo = new THREE.SphereGeometry(radius, radialSegs, 8);
    const topCap = new THREE.Mesh(capGeo, material);
    topCap.position.y = cylHeight * 0.5;
    topCap.castShadow = true;
    group.add(topCap);

    const botCap = new THREE.Mesh(capGeo, material);
    botCap.position.y = -cylHeight * 0.5;
    botCap.castShadow = true;
    group.add(botCap);

    return group;
  }

  // 輔助函式：建立頭部（半徑 0.38 的球體，加上眼睛與頭髮或安全帽）
  createCharacterHead(headgearType = 'hair', headgearColor = 0x3b2f2f) {
    const headGroup = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xeab693, roughness: 0.72 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.35 });

    // 頭：球（半徑 0.38）
    const headRadius = 0.38;
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 16, 14), skinMat);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    headGroup.add(headMesh);

    // 眼睛（左右兩顆深色小球，朝向 +Z 前方）
    const eyeGeo = new THREE.SphereGeometry(0.045, 8, 8);
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.13, 0.03, 0.345);
    headGroup.add(leftEye);

    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.13, 0.03, 0.345);
    headGroup.add(rightEye);

    if (headgearType === 'helmet') {
      // 安全帽（半圓頂殼 + 前帽簷）
      const helmetMat = new THREE.MeshStandardMaterial({ color: headgearColor, roughness: 0.4 });
      const domeGeo = new THREE.SphereGeometry(headRadius * 1.07, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
      const domeMesh = new THREE.Mesh(domeGeo, helmetMat);
      domeMesh.position.y = 0.02;
      domeMesh.castShadow = true;
      headGroup.add(domeMesh);

      // 安全帽前緣帽簷
      const visorGeo = new THREE.CylinderGeometry(headRadius * 1.08, headRadius * 1.12, 0.06, 16, 1, false, -Math.PI * 0.35, Math.PI * 0.7);
      const visorMesh = new THREE.Mesh(visorGeo, helmetMat);
      visorMesh.position.set(0, 0.06, 0.03);
      visorMesh.rotation.x = 0.18;
      visorMesh.castShadow = true;
      headGroup.add(visorMesh);
    } else {
      // 頭髮（覆蓋頭頂與後腦的髮帽 + 前額瀏海小球）
      const hairMat = new THREE.MeshStandardMaterial({ color: headgearColor, roughness: 0.85 });
      const hairCapGeo = new THREE.SphereGeometry(headRadius * 1.05, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58);
      const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
      hairCap.rotation.x = -0.22; // 往後腦勺傾斜覆蓋
      hairCap.position.set(0, 0.02, -0.02);
      hairCap.castShadow = true;
      headGroup.add(hairCap);

      // 前額立體瀏海
      const bang1 = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), hairMat);
      bang1.position.set(-0.12, 0.26, 0.27);
      bang1.castShadow = true;
      headGroup.add(bang1);

      const bang2 = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), hairMat);
      bang2.position.set(0.1, 0.27, 0.28);
      bang2.castShadow = true;
      headGroup.add(bang2);
    }

    return headGroup;
  }

  // 建立走路路人模型：頭（球 0.38+眼睛+頭髮）、身體（膠囊）、手（細膠囊掛肩膀關節）、腳（膠囊掛髖關節）
  createWalkerMesh(shirtColor, hairColor = 0x3b2f2f) {
    const root = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xeab693, roughness: 0.72 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.75 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x263040, roughness: 0.82 });

    // 1. 身體：膠囊（半徑 0.28，總高度 0.88）
    const torso = this.createCapsuleMesh(0.28, 0.88, shirtMat, 14);
    torso.position.y = 1.12;
    root.add(torso);

    // 2. 頭：球（半徑 0.38）+ 眼睛 + 頭髮
    const head = this.createCharacterHead('hair', hairColor);
    head.position.y = 1.92;
    root.add(head);

    // 3. 腳：膠囊（半徑 0.11，總高度 0.76），掛在左右髖關節上
    const hipY = 0.72;
    const leftLegPivot = new THREE.Group(); // 左髖關節
    leftLegPivot.position.set(-0.14, hipY, 0);
    const leftLeg = this.createCapsuleMesh(0.11, 0.76, pantsMat, 10);
    leftLeg.position.y = -0.34;
    leftLegPivot.add(leftLeg);
    root.add(leftLegPivot);

    const rightLegPivot = new THREE.Group(); // 右髖關節
    rightLegPivot.position.set(0.14, hipY, 0);
    const rightLeg = this.createCapsuleMesh(0.11, 0.76, pantsMat, 10);
    rightLeg.position.y = -0.34;
    rightLegPivot.add(rightLeg);
    root.add(rightLegPivot);

    // 4. 手：細膠囊（半徑 0.075，總高度 0.64），掛在左右肩膀關節上
    const shoulderY = 1.42;
    const leftArmPivot = new THREE.Group(); // 左肩膀關節
    leftArmPivot.position.set(-0.35, shoulderY, 0);
    const leftArm = this.createCapsuleMesh(0.075, 0.64, skinMat, 10);
    leftArm.position.y = -0.26;
    leftArmPivot.add(leftArm);
    root.add(leftArmPivot);

    const rightArmPivot = new THREE.Group(); // 右肩膀關節
    rightArmPivot.position.set(0.35, shoulderY, 0);
    const rightArm = this.createCapsuleMesh(0.075, 0.64, skinMat, 10);
    rightArm.position.y = -0.26;
    rightArmPivot.add(rightArm);
    root.add(rightArmPivot);

    return { root, leftLegPivot, rightLegPivot, leftArmPivot, rightArmPivot };
  } // createWalkerMesh 函式結束

  // 建立騎腳踏車路人模型：頭（球 0.38+眼睛+安全帽）、身體（膠囊）、手（細膠囊掛肩膀關節握把）、腳（膠囊掛髖關節）
  createCyclistMesh(bikeColor, shirtColor, helmetColor = 0xe8ecef) {
    const root = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: bikeColor, roughness: 0.5 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e2229, roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xeab693, roughness: 0.72 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.75 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x263040, roughness: 0.82 });

    // 腳踏車車輪與車架
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.1, 14);
    wheelGeo.rotateZ(Math.PI / 2);

    const frontWheel = new THREE.Mesh(wheelGeo, tireMat);
    frontWheel.position.set(0, 0.36, 0.72);
    frontWheel.castShadow = true;
    root.add(frontWheel);

    const backWheel = new THREE.Mesh(wheelGeo, tireMat);
    backWheel.position.set(0, 0.36, -0.72);
    backWheel.castShadow = true;
    root.add(backWheel);

    const frameBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.38), frameMat);
    frameBar.position.set(0, 0.64, 0);
    frameBar.rotation.x = 0.12;
    frameBar.castShadow = true;
    root.add(frameBar);

    const forkBar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 8), frameMat);
    forkBar.position.set(0, 0.68, 0.62);
    forkBar.rotation.x = -0.25;
    forkBar.castShadow = true;
    root.add(forkBar);

    const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.08), frameMat);
    handlebar.position.set(0, 1.02, 0.54);
    handlebar.castShadow = true;
    root.add(handlebar);

    // 騎士身體群組（坐在車座上微微前傾）
    const riderGroup = new THREE.Group();
    riderGroup.position.set(0, 0.82, -0.14);
    root.add(riderGroup);

    // 1. 身體：膠囊（半徑 0.27，總高度 0.84）
    const torso = this.createCapsuleMesh(0.27, 0.84, shirtMat, 14);
    torso.position.set(0, 0.42, 0.04);
    torso.rotation.x = 0.26; // 騎車微微前傾
    riderGroup.add(torso);

    // 2. 頭：球（半徑 0.38）+ 眼睛 + 安全帽
    const head = this.createCharacterHead('helmet', helmetColor);
    head.position.set(0, 1.18, 0.16);
    riderGroup.add(head);

    // 3. 腳：膠囊（半徑 0.105，總高度 0.68），掛在左右髖關節上
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.15, 0.1, 0);
    const leftLeg = this.createCapsuleMesh(0.105, 0.68, pantsMat, 10);
    leftLeg.position.y = -0.26;
    leftLegPivot.rotation.x = -0.45; // 向前踩踏姿勢
    leftLegPivot.add(leftLeg);
    riderGroup.add(leftLegPivot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.15, 0.1, 0);
    const rightLeg = this.createCapsuleMesh(0.105, 0.68, pantsMat, 10);
    rightLeg.position.y = -0.26;
    rightLegPivot.rotation.x = -0.15;
    rightLegPivot.add(rightLeg);
    riderGroup.add(rightLegPivot);

    // 4. 手：細膠囊（半徑 0.072，總高度 0.66），掛在左右肩膀關節並前伸握住車把手
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.33, 0.72, 0.1);
    const leftArm = this.createCapsuleMesh(0.072, 0.66, skinMat, 10);
    leftArm.position.y = -0.26;
    leftArmPivot.rotation.x = -0.95; // 雙手前伸握住車把手
    leftArmPivot.add(leftArm);
    riderGroup.add(leftArmPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.33, 0.72, 0.1);
    const rightArm = this.createCapsuleMesh(0.072, 0.66, skinMat, 10);
    rightArm.position.y = -0.26;
    rightArmPivot.rotation.x = -0.95;
    rightArmPivot.add(rightArm);
    riderGroup.add(rightArmPivot);

    return { root, frontWheel, backWheel, leftLegPivot, rightLegPivot };
  } // createCyclistMesh 函式結束

  createAgents() { // 建立走路與騎腳踏車的路人，並指定可從一個點移動到另一個點的路徑點陣列
    const yGround = this.platforms[0].topY; // 取得平台表面高度作為移動基準 Y
    const waypoints = [ // 串聯三塊平台與橋樑的通行節點座標
      new THREE.Vector3(-12, yGround, 4), // 點 0：左側平台中心
      new THREE.Vector3(-5, yGround, -0.7), // 點 1：左-中橋樑銜接處
      new THREE.Vector3(2, yGround, -6), // 點 2：中央平台中心
      new THREE.Vector3(8, yGround, 0), // 點 3：中-右橋樑銜接處
      new THREE.Vector3(14, yGround, 6), // 點 4：右側平台中心
      new THREE.Vector3(1, yGround, 5) // 點 5：右-左橋樑銜接處
    ]; // 路徑點陣列結束

    const walker1 = this.createWalkerMesh(0xe05353, 0x2b2118); // 走路路人 1（珊瑚紅膠囊衣、深棕頭髮）
    this.scene.add(walker1.root); // 加入場景
    this.agents.push({ // 登錄走路路人 1 的移動狀態
      type: 'walker', // 類型為走路路人
      rig: walker1, // 模型與關節參考
      waypoints, // 可前往的路徑點清單
      currentTargetIdx: 1, // 目前前往的目標節點索引
      speed: 2.6, // 行走移動速度（單位/秒）
      phase: 0 // 擺動步態相位
    }); // 推入 agents 陣列

    const walker2 = this.createWalkerMesh(0x36a89f, 0x6b3e26); // 走路路人 2（青綠膠囊衣、栗色頭髮）
    this.scene.add(walker2.root); // 加入場景
    this.agents.push({ // 登錄走路路人 2 的移動狀態
      type: 'walker', // 類型為走路路人
      rig: walker2, // 模型與關節參考
      waypoints, // 共用連通節點清單
      currentTargetIdx: 4, // 從不同節點出發前往點 4
      speed: 2.2, // 行走移動速度
      phase: 2.1 // 錯開步態相位
    }); // 推入 agents 陣列

    const cyclist1 = this.createCyclistMesh(0xe68a15, 0x2e6fd9, 0xdbe2e8); // 騎腳踏車路人 1（橘車架、藍上衣、淺灰安全帽）
    this.scene.add(cyclist1.root); // 加入場景
    this.agents.push({ // 登錄騎腳踏車路人 1 的移動狀態
      type: 'cyclist', // 類型為騎腳踏車路人
      rig: cyclist1, // 模型與車輪參考
      waypoints, // 沿節點間移動
      currentTargetIdx: 2, // 初始目標節點索引
      speed: 5.4, // 騎腳踏車速度較快
      phase: 0.7 // 動畫相位
    }); // 推入 agents 陣列

    const cyclist2 = this.createCyclistMesh(0x25a195, 0xe0a408, 0xd13440); // 騎腳踏車路人 2（綠車架、黃上衣、紅色安全帽）
    this.scene.add(cyclist2.root); // 加入場景
    this.agents.push({ // 登錄騎腳踏車路人 2 的移動狀態
      type: 'cyclist', // 類型為騎腳踏車路人
      rig: cyclist2, // 模型與車輪參考
      waypoints, // 沿節點間移動
      currentTargetIdx: 5, // 初始目標節點索引
      speed: 4.8, // 騎腳踏車速度
      phase: 3.4 // 動畫相位
    }); // 推入 agents 陣列

    this.agents.forEach((agent, idx) => { // 設定每位路人初始位置在某個節點上
      const startPt = waypoints[idx % waypoints.length]; // 取得起始節點座標
      agent.rig.root.position.copy(startPt); // 將路人放到起始節點
    }); // 初始化位置迴圈結束
  } // createAgents 函式結束

  update(dt) { // 每幀更新水面微動、攝影機平滑俯視角度與所有路人移動
    const safeDt = Math.min(dt, 0.05); // 限制單幀最大時間增量避免切分頁後跳動
    this.elapsedTime += safeDt; // 累加總時間

    // 讓俯視角度平滑趨近滑鼠上下移動所指定的 targetPitchDeg（15° 到 90°）
    if (Math.abs(this.targetPitchDeg - this.camPitchDeg) > 0.01) {
      this.camPitchDeg += (this.targetPitchDeg - this.camPitchDeg) * 0.12;
      this.applyCameraTransform();
    }

    if (this.waterMesh) { // 若水面存在則更新柔和起伏
      this.waterMesh.position.y = -1.2 + Math.sin(this.elapsedTime * 1.8) * 0.08; // 水面上下微幅波動
    } // 水面更新結束

    this.agents.forEach((agent) => { // 更新每位路人從目前位置前往下一個目標點
      const target = agent.waypoints[agent.currentTargetIdx]; // 取得目前目標點向量
      const pos = agent.rig.root.position; // 取得路人目前位置向量
      const toTarget = new THREE.Vector3().subVectors(target, pos); // 計算目前位置到目標點的向量
      const dist = toTarget.length(); // 計算剩餘距離

      if (dist < 0.25) { // 若已抵達目前目標點附近
        agent.currentTargetIdx = (agent.currentTargetIdx + 1) % agent.waypoints.length; // 切換至下一個點
      } else { // 尚未抵達則沿方向向量移動
        toTarget.normalize(); // 取得單位移動方向
        pos.addScaledVector(toTarget, agent.speed * safeDt); // 依速度與時間增量推進位置
        const lookAtPos = pos.clone().add(toTarget); // 計算面向前方的位置
        agent.rig.root.lookAt(lookAtPos); // 讓路人或腳踏車車頭朝向移動方向
      } // 移動分支結束

      agent.phase += safeDt * agent.speed * 2.4; // 更新肢體或車輪轉動相位

      if (agent.type === 'walker') { // 走路路人的四肢擺動動畫
        const swing = Math.sin(agent.phase) * 0.55; // 計算前後擺動角度
        agent.rig.leftLegPivot.rotation.x = swing; // 左腿前後擺動
        agent.rig.rightLegPivot.rotation.x = -swing; // 右腿反向擺動
        agent.rig.leftArmPivot.rotation.x = -swing * 0.8; // 左臂配合反向擺動
        agent.rig.rightArmPivot.rotation.x = swing * 0.8; // 右臂配合擺動
      } else if (agent.type === 'cyclist') { // 騎腳踏車路人的車輪與踩踏動畫
        agent.rig.frontWheel.rotation.x += safeDt * agent.speed * 2.8; // 前輪向前滾動
        agent.rig.backWheel.rotation.x += safeDt * agent.speed * 2.8; // 後輪向前滾動
        const pedalSwing = Math.sin(agent.phase * 1.4) * 0.25; // 雙腳踩踏微幅擺動
        agent.rig.leftLegPivot.rotation.x = -0.35 + pedalSwing;
        agent.rig.rightLegPivot.rotation.x = -0.35 - pedalSwing;
      } // 動作更新分支結束
    }); // 路人迴圈結束
  } // update 函式結束

  // 依據 viewSize（距離）、camPitchDeg（15°~90° 俯視仰角）與 camYaw（水平旋轉角）計算球座標攝影機位置
  applyCameraTransform() {
    if (!this.camera) return;
    const radius = 44 * (this.viewSize / 38); // 依據 viewSize 計算攝影機到目標點的半徑距離
    const clampedPitch = Math.max(15, Math.min(89.9, this.camPitchDeg)); // 限制在 15° 到 90°（避免 90° 正上方萬向節鎖死）
    const pitchRad = THREE.MathUtils.degToRad(clampedPitch); // 角度轉弧度

    const horizDist = radius * Math.cos(pitchRad); // 水平投影距離
    const offsetY = radius * Math.sin(pitchRad); // 垂直高度偏移
    const offsetX = horizDist * Math.sin(this.camYaw); // X 軸偏移
    const offsetZ = horizDist * Math.cos(this.camYaw); // Z 軸偏移

    this.camera.position.set(
      this.camTarget.x + offsetX,
      this.camTarget.y + offsetY,
      this.camTarget.z + offsetZ
    );
    this.camera.lookAt(this.camTarget); // 攝影機始終對準場景中心目標點
  } // applyCameraTransform 函式結束

  // 滑鼠上下移動時更新俯視角度（視窗最上方 = 90° 正俯視，最下方 = 15° 低角度俯視）
  handleMouseMove(my, canvasHeight) {
    const ratio = Math.max(0, Math.min(1, my / Math.max(1, canvasHeight))); // 0（最上）到 1（最下）
    this.targetPitchDeg = 90 - ratio * (90 - 15); // 線性映射至 90° ~ 15°
  } // handleMouseMove 函式結束

  // 滑鼠按下左鍵開始水平旋轉
  startRotate(mx) {
    this.isDragging = true;
    this.lastMouseX = mx;
  } // startRotate 函式結束

  // 按住滑鼠左鍵拖曳時旋轉水平角度 camYaw
  updateRotate(mx) {
    if (!this.isDragging) return;
    const dx = mx - this.lastMouseX;
    this.lastMouseX = mx;
    this.camYaw -= dx * 0.008; // 依水平位移量旋轉攝影機
    this.applyCameraTransform();
  } // updateRotate 函式結束

  // 放開滑鼠左鍵結束旋轉
  stopRotate() {
    this.isDragging = false;
  } // stopRotate 函式結束

  handleWheel(deltaY) { // 處理滾輪事件並更新 viewSize
    this.viewSize += deltaY * 0.025; // 依滾輪捲動方向增減 viewSize
    this.viewSize = Math.max(this.minViewSize, Math.min(this.maxViewSize, this.viewSize)); // 將 viewSize 限制在合法範圍內
    this.applyCameraTransform(); // 即時套用新的縮放位置
  } // handleWheel 函式結束

  resize(w, h) { // 視窗大小改變時更新攝影機與渲染器
    if (!this.camera || !this.renderer) return; // 尚未初始化完成時安全返回
    this.camera.aspect = w / Math.max(1, h); // 更新透視攝影機長寬比
    this.camera.updateProjectionMatrix(); // 重新計算投影矩陣
    this.renderer.setSize(w, h); // 更新 WebGL 渲染器尺寸
  } // resize 函式結束

  render() { // 執行 Three.js 場景渲染
    this.renderer.render(this.scene, this.camera); // 使用攝影機將場景繪製到 WebGL 畫布
  } // render 函式結束
} // FloatingSceneManager 類別結束