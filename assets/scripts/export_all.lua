-- Momently GBA Asset Exporter & Layer Organizer for Aseprite
-- Run via CLI: aseprite -b --script assets/scripts/export_all.lua
-- Or inside Aseprite: File -> Scripts -> export_all

local sprite = app.activeSprite
if not sprite then
  print("Buka salah satu file di assets/aseprite/*.aseprite terlebih dahulu!")
  return
end

app.transaction(function()
  sprite.gridBounds = Rectangle(0, 0, 16, 16)
end)

local outDir = app.fs.filePath(sprite.filename)
local baseName = app.fs.fileTitle(sprite.filename)
app.command.ExportSpriteSheet {
  ui = false,
  type = SpriteSheetType.HORIZONTAL,
  textureFilename = outDir .. "/" .. baseName .. "_sheet.png",
  dataFilename = outDir .. "/" .. baseName .. "_sheet.json",
  dataFormat = SpriteSheetDataFormat.JSON_HASH
}
print("Exported sprite sheet for: " .. baseName)
