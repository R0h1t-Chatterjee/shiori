import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import {
  BoxGeometry,
  Group,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Texture,
  LinearFilter,
} from "three";
import type { CatalogMovie } from "../../services/movieCatalog/movieCatalog.types";
import { spiralPose } from "./preview.model";

interface Props {
  movies: CatalogMovie[];
  active: boolean;
  progress: RefObject<number>;
  onFailure: () => void;
  onReady: () => void;
}

function Posters({ movies, active, progress, onFailure, onReady }: Props) {
  const group = useRef<Group>(null);
  const current = useRef(0);
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const width = useThree((state) => state.viewport.width);
  const resources = useMemo(
    () => ({
      frame: new BoxGeometry(1.2, 1.8, 0.065),
      face: new PlaneGeometry(1.14, 1.74),
      rim: new MeshBasicMaterial({ color: "#8b713d" }),
      backs: new MeshBasicMaterial({ color: "#141b22" }),
      faces: movies.map(() => new MeshBasicMaterial({ color: "#141b22" })),
    }),
    [movies],
  );

  useEffect(() => {
    let alive = true;
    let settled = 0;
    const textures: Texture[] = [];
    const images: HTMLImageElement[] = [];
    const timers: number[] = [];
    const previousShaderError = gl.debug.onShaderError;
    gl.debug.onShaderError = () => onFailure();
    const settle = (ok: boolean) => {
      if (!alive) return;
      settled++;
      if (!ok) {
        onFailure();
        return;
      }
      if (settled === movies.length) {
        onReady();
      }
      invalidate();
    };
    movies.forEach((movie, i) => {
      const image = new Image();
      images.push(image);
      let finished = false;
      const finish = (ok: boolean) => {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        settle(ok);
      };
      const timer = window.setTimeout(() => finish(false), 10_000);
      timers.push(timer);
      image.crossOrigin = "anonymous";
      image.onload = () => {
        if (!alive || finished) return;
        if (!image.naturalWidth || !image.naturalHeight) return finish(false);
        try {
          // Bound uploaded texture dimensions even for a custom catalogue adapter.
          const bitmap = document.createElement("canvas");
          const scale = Math.min(
            1,
            512 / Math.max(image.naturalWidth, image.naturalHeight),
          );
          bitmap.width = Math.max(1, Math.round(image.naturalWidth * scale));
          bitmap.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = bitmap.getContext("2d");
          if (!context) return finish(false);
          context.drawImage(image, 0, 0, bitmap.width, bitmap.height);
          const texture = new Texture(bitmap);
          textures.push(texture);
          texture.colorSpace = SRGBColorSpace;
          texture.generateMipmaps = false;
          texture.minFilter = LinearFilter;
          const imageAspect = image.naturalWidth / image.naturalHeight;
          const faceAspect = 1.14 / 1.74;
          if (imageAspect > faceAspect) {
            texture.repeat.x = faceAspect / imageAspect;
            texture.offset.x = (1 - texture.repeat.x) / 2;
          } else {
            texture.repeat.y = imageAspect / faceAspect;
            texture.offset.y = (1 - texture.repeat.y) / 2;
          }
          texture.needsUpdate = true;
          const material = resources.faces[i];
          if (material) {
            material.color.set("#ffffff");
            material.map = texture;
            material.needsUpdate = true;
          }
          finish(true);
        } catch {
          finish(false);
        }
      };
      image.onerror = () => finish(false);
      image.src = movie.posterUrl ?? "";
    });
    const canvas = gl.domElement;
    const lost = (event: Event) => {
      event.preventDefault();
      onFailure();
    };
    canvas.addEventListener("webglcontextlost", lost);
    return () => {
      alive = false;
      timers.forEach((timer) => window.clearTimeout(timer));
      images.forEach((image) => {
        image.onload = null;
        image.onerror = null;
        image.src = "";
      });
      textures.forEach((texture) => texture.dispose());
      resources.faces.forEach((face) => {
        face.map = null;
        face.needsUpdate = true;
      });
      canvas.removeEventListener("webglcontextlost", lost);
      gl.debug.onShaderError = previousShaderError;
    };
  }, [movies, resources, gl, invalidate, onFailure, onReady]);

  useEffect(() => {
    if (!active) return;
    const wake = () => invalidate();
    invalidate();
    window.addEventListener("scroll", wake, { passive: true });
    return () => window.removeEventListener("scroll", wake);
  }, [active, invalidate]);

  useEffect(
    () => () => {
      resources.frame.dispose();
      resources.face.dispose();
      resources.rim.dispose();
      resources.backs.dispose();
      resources.faces.forEach((face) => face.dispose());
    },
    [resources],
  );

  useFrame((_, delta) => {
    current.current +=
      (progress.current - current.current) *
      (1 - Math.exp(-Math.min(delta, 0.05) * 7));
    if (Math.abs(progress.current - current.current) > 0.0005) invalidate();
    group.current?.children.forEach((child, i) => {
      const pose = spiralPose(i, movies.length, current.current);
      child.position.set(pose.x, pose.y, pose.z);
      child.rotation.set(0, pose.yaw, pose.roll);
    });
  });

  return (
    <group ref={group} scale={Math.min(1, width / 13)} position={[0, 0.2, 0]}>
      {movies.map((movie, i) => {
        const pose = spiralPose(i, movies.length, 0);
        return (
          <group
            key={movie.id}
            position={[pose.x, pose.y, pose.z]}
            rotation={[0, pose.yaw, pose.roll]}
          >
            <mesh geometry={resources.frame} material={resources.rim} />
            <mesh
              geometry={resources.face}
              material={resources.faces[i]}
              position={[0, 0, 0.034]}
            />
            <mesh
              geometry={resources.face}
              material={resources.backs}
              position={[0, 0, -0.034]}
              rotation={[0, Math.PI, 0]}
            />
          </group>
        );
      })}
    </group>
  );
}

export default function SpiralCanvas(props: Props) {
  return (
    <Canvas
      camera={{ position: [0, 0, 12], fov: 36, near: 0.1, far: 40 }}
      dpr={[1, 1.25]}
      frameloop={props.active ? "demand" : "never"}
      gl={{
        alpha: true,
        antialias: true,
        stencil: false,
        powerPreference: "low-power",
      }}
      resize={{ scroll: false }}
      onCreated={({ gl }) => gl.setClearColor(0, 0)}
    >
      <Posters {...props} />
    </Canvas>
  );
}
