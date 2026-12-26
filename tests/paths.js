// 测试脚本共用的路径。可用环境变量覆盖：GAME_DIR 游戏目录，OUT_DIR 截图输出目录，CJK_FONT 中文字体文件
const path=require('path'),fs=require('fs');
const dir=d=>path.resolve(d)+path.sep;
exports.GAME=dir(process.env.GAME_DIR||path.join(__dirname,'..','game'));
exports.OUT=dir(process.env.OUT_DIR||path.join(__dirname,'out'));fs.mkdirSync(exports.OUT,{recursive:true});
exports.FONT=process.env.CJK_FONT||(process.platform==='win32'?'C:/Windows/Fonts/msyh.ttc':'/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc');
