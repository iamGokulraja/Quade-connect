import { useSignedUrl, initials } from "../../hooks/spotlight";

// ring = a colourful gradient ring around the photo (story style).
export default function Avatar({ name, path, size = 40, ring = false }) {
  const url = useSignedUrl(path);
  const style = { width: size, height: size };
  const face = url ? (
    <img src={url} alt={name || ""} style={style} className="shrink-0 rounded-full object-cover" />
  ) : (
    <span style={{ ...style, fontSize: size / 2.6 }} className="grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-600/40 to-violet-600/40 font-bold text-sky-100">
      {initials(name)}
    </span>
  );
  return ring ? (
    <span className="inline-flex shrink-0 rounded-full bg-gradient-to-tr from-pink-500 via-fuchsia-500 to-sky-400 p-[2px]"><span className="flex rounded-full bg-[#111C32] p-[2px]">{face}</span></span>
  ) : face;
}
