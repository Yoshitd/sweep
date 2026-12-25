// Scripts that run on the Mac with osascript -l JavaScript. Each defines run(argv). They hold no page state.

/**
 * Watches the clipboard for copied screenshots. argv: [folder for kept copies]. Prints one JSON object per line:
 *   {t:'ready', folder, holding}     at the start. folder: where macOS saves screenshots. holding: the kept copy already on the clipboard, or ''
 *   {t:'denied', folder}             macOS does not let us look into that folder; ends
 *   {t:'shots', dir, shots:[path]}   screenshot files were copied. Copies of them are in kept/dir, and the clipboard has those now,
 *                                    so the files themselves can go without breaking the paste
 *   {t:'picture', dir, like:[path]}  a picture was copied that is as large as these screenshots, newest first. It is in kept/dir/clipboard.png
 *   {t:'other'}                      something else was copied
 * Only files that macOS itself marked as a screenshot count, and only directly in that folder. Ends by itself after six hours.
 */
export const WATCHER = `
function run(argv) {
  ObjC.import('AppKit'); ObjC.import('ImageIO');
  var PRIVATE = ['org.nspasteboard.ConcealedType', 'org.nspasteboard.TransientType', 'com.agilebits.onepassword'];
  var MARK = 'com.apple.metadata:kMDItemIsScreenCapture', PICTURE = /\\.(png|jpe?g|heic|tiff?)$/i;
  var WAIT = 0.35, end = Date.now() + 6 * 3600 * 1000, kept = argv[0], made = 0;
  var out = $.NSFileHandle.fileHandleWithStandardOutput, fm = $.NSFileManager.defaultManager;
  var pb = $.NSPasteboard.generalPasteboard, count = Number(pb.changeCount);

  function say(o) { out.writeData($(JSON.stringify(o) + '\\n').dataUsingEncoding(4)); }
  function str(x) { return !x || x.isNil() ? '' : String(ObjC.unwrap(x)); }
  function parent(p) { return p.slice(0, p.lastIndexOf('/')); }
  function name(p) { return p.slice(p.lastIndexOf('/') + 1); }
  function real(p) { return str($(p).stringByExpandingTildeInPath.stringByResolvingSymlinksInPath); }
  function folder() {
    var d = $.NSUserDefaults.standardUserDefaults.persistentDomainForName('com.apple.screencapture');
    return real((d.isNil() ? '' : str(d.objectForKey('location'))) || '~/Desktop');
  }
  function names(dir) { var n = fm.contentsOfDirectoryAtPathError($(dir), null); return n.isNil() ? null : ObjC.deepUnwrap(n); }
  function attributes(p) { return fm.attributesOfItemAtPathError($(p), null); }
  function isShot(p) {
    var a = PICTURE.test(p) ? attributes(p) : null, x = !a || a.isNil() ? null : a.objectForKey('NSFileExtendedAttributes');
    return !!x && !x.isNil() && !x.objectForKey(MARK).isNil();
  }
  function sizeOf(p) {
    var s = $.CGImageSourceCreateWithURL($.NSURL.fileURLWithPath($(p)), null), i = s ? ObjC.deepUnwrap(ObjC.castRefToObject($.CGImageSourceCopyPropertiesAtIndex(s, 0, null))) : null;
    return i ? i.PixelWidth + 'x' + i.PixelHeight : '';
  }
  function newDir() {
    var dir = Date.now() + '-' + (++made);
    return fm.createDirectoryAtPathWithIntermediateDirectoriesAttributesError($(kept + '/' + dir), true, $.NSDictionary.dictionary, null) ? dir : '';
  }
  function copiedFiles() {
    var items = pb.pasteboardItems, paths = [];
    for (var i = 0; !items.isNil() && i < Number(items.count); i++) {
      var s = items.objectAtIndex(i).stringForType('public.file-url'), url = !s || s.isNil() ? null : $.NSURL.URLWithString(s);
      if (url && !url.isNil()) paths.push(str(url.filePathURL.path));
    }
    return paths.filter(Boolean);
  }
  function png(p) {
    var data = $.NSData.dataWithContentsOfFile($(p));
    if (/\\.png$/i.test(p)) return data;
    var rep = $.NSBitmapImageRep.imageRepWithData(data);
    return rep.isNil() ? rep : rep.representationUsingTypeProperties(4, $.NSDictionary.dictionary);
  }

  /** The clipboard holds only where a file is. It gets the same files again, from copies that stay for a while; one alone also as a picture. */
  function files(paths) {
    var from = folder(), shots = paths.filter(function (p) { return real(parent(p)) === from && isShot(p); });
    if (!shots.length) return null;
    var dir = newDir(), items = [];
    if (!dir) return null;
    for (var i = 0; i < paths.length; i++) {
      var p = paths[i], item = $.NSPasteboardItem.alloc.init;
      if (shots.indexOf(p) >= 0) {
        var copy = kept + '/' + dir + '/' + name(p);
        if (!fm.copyItemAtPathToPathError($(p), $(copy), null)) return null;
        p = copy;
      }
      item.setStringForType($.NSURL.fileURLWithPath($(p)).absoluteString, 'public.file-url');
      if (paths.length === 1) { var data = png(p); if (!data.isNil()) item.setDataForType(data, 'public.png'); }
      items.push(item);
    }
    if (Number(pb.changeCount) !== count) return null; // something newer is there already
    pb.clearContents;
    var done = pb.writeObjects($(items));
    count = Number(pb.changeCount);
    return done ? { t: 'shots', dir: dir, shots: shots } : null;
  }
  function picture(types) {
    var type = types.indexOf('public.png') >= 0 ? 'public.png' : types.indexOf('public.tiff') >= 0 ? 'public.tiff' : '';
    if (!type) return null;
    var data = pb.dataForType(type), rep = data.isNil() ? data : $.NSBitmapImageRep.imageRepWithData(data);
    if (rep.isNil()) return null;
    var size = Number(rep.pixelsWide) + 'x' + Number(rep.pixelsHigh), from = folder();
    var like = (names(from) || []).map(function (n) { return from + '/' + n; }).filter(function (p) { return isShot(p) && sizeOf(p) === size; });
    if (!like.length) return null;
    if (type !== 'public.png') data = rep.representationUsingTypeProperties(4, $.NSDictionary.dictionary);
    var dir = newDir();
    if (!dir || data.isNil() || !data.writeToFileAtomically($(kept + '/' + dir + '/clipboard.png'), true)) return null;
    var age = {}; like.forEach(function (p) { age[p] = Number(attributes(p).fileModificationDate.timeIntervalSince1970); });
    return { t: 'picture', dir: dir, like: like.sort(function (a, b) { return age[b] - age[a]; }) };
  }
  function look() {
    var types = ObjC.deepUnwrap(pb.types) || [];
    if (PRIVATE.some(function (t) { return types.indexOf(t) >= 0; })) return null;
    var paths = types.indexOf('public.file-url') >= 0 ? copiedFiles() : [];
    return paths.length ? files(paths) : picture(types);
  }

  var start = folder();
  if (!names(start)) { say({ t: 'denied', folder: start }); return; }
  var held = copiedFiles().filter(function (p) { return p.indexOf(kept + '/') === 0; })[0];
  say({ t: 'ready', folder: start, holding: held ? name(parent(held)) : '' });
  while (Date.now() < end) {
    var c = Number(pb.changeCount);
    if (c !== count) {
      count = c;
      var got = null;
      try { got = look(); } catch (e) { $.NSFileHandle.fileHandleWithStandardError.writeData($(String(e) + '\\n').dataUsingEncoding(4)); }
      say(got || { t: 'other' });
    }
    $.NSThread.sleepForTimeInterval(WAIT);
  }
}`;
