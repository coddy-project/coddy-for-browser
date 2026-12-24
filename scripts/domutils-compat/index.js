// cheerio-select 2 and its css-select adapter still expect domutils 3's
// re-exports. Drop this bridge when cheerio-select supports domutils 4.
export * from "domutils-modern";
export { hasChildren, isCDATA, isComment, isDocument, isTag, isText } from "domhandler";
