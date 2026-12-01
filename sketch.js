let sceneManager; // 儲存 3D 場景管理器實例的變數

function setup() { // p5.js 初始化函式，程式啟動時執行一次
  const p5Canvas = createCanvas(windowWidth, windowHeight); // 建立與視窗同大小的 p5.js 畫布
  p5Canvas.style('position', 'fixed'); // 固定定位於視窗
  p5Canvas.style('top', '0'); // 對齊頂部
  p5Canvas.style('left', '0'); // 對齊左側
  p5Canvas.style('z-index', '1'); // 放在 Three.js 畫布上方
  p5Canvas.style('pointer-events', 'none'); // 讓事件不會被透明畫布阻擋

  sceneManager = new FloatingSceneManager(); // 建立 3D 場景管理器物件
  sceneManager.init(windowWidth, windowHeight); // 明確傳入寬高初始化 Three.js 場景
} // setup 函式結束

function draw() { // p5.js 每幀繪製函式，持續更新畫面
  clear(); // 清除 p5.js 2D 畫布為透明，讓底下的 Three.js 3D 場景完整透出
  if (sceneManager) { // 確認場景管理器已成功建立
    const dtSec = (typeof deltaTime === 'number' ? deltaTime : 16.67) * 0.001; // 取得安全的秒數增量
    sceneManager.update(dtSec); // 更新水面微動、攝影機角度與路人/腳踏車移動
    sceneManager.render(); // 渲染 Three.js 3D 場景
  } // 條件判斷結束
} // draw 函式結束

function mouseMoved() { // 滑鼠在畫面上移動時（未按鍵）控制俯視角度（90° ~ 15°）
  if (sceneManager) {
    sceneManager.handleMouseMove(mouseY, height);
  }
}

function mousePressed() { // 滑鼠按下左鍵時開始旋轉攝影機
  if (sceneManager && mouseButton === LEFT) {
    sceneManager.startRotate(mouseX);
  }
}

function mouseDragged() { // 按住滑鼠左鍵拖曳時水平旋轉攝影機，同時也同步更新上下俯視角度
  if (sceneManager) {
    sceneManager.handleMouseMove(mouseY, height);
    if (mouseButton === LEFT) {
      sceneManager.updateRotate(mouseX);
    }
  }
}

function mouseReleased() { // 放開滑鼠按鍵時停止旋轉
  if (sceneManager) {
    sceneManager.stopRotate();
  }
}

function mouseWheel(event) { // p5.js 滑鼠滾輪事件回呼函式
  if (sceneManager) { // 確認場景管理器存在
    sceneManager.handleWheel(event.delta); // 依據滾輪偏移量更新 viewSize 與攝影機縮放
  } // 條件判斷結束
  return false; // 防止滾輪觸發瀏覽器預設頁面捲動
} // mouseWheel 函式結束

function windowResized() { // 當瀏覽器視窗大小改變時自動觸發
  resizeCanvas(windowWidth, windowHeight); // 重新調整 p5.js 畫布尺寸
  if (sceneManager) { // 確認場景管理器存在
    sceneManager.resize(windowWidth, windowHeight); // 同步更新 Three.js 攝影機長寬比與渲染器大小
  } // 條件判斷結束
} // windowResized 函式結束