// A recording stand-in for `three`, so the spike's scene code runs in jsdom, which has no WebGL.
export const fake = {
  failRenderer: undefined as unknown,
  renderers: [] as FakeRenderer[],
  geometries: [] as Disposable[],
  materials: [] as FakeMaterial[],
  textures: [] as FakeTexture[],
  textureRequests: [] as { url: string; onLoad: (texture: FakeTexture) => void; onError: () => void }[],
  gltfParses: [] as { bytes: ArrayBuffer; onLoad: (gltf: { scene: FakeObject }) => void; onError: (error: unknown) => void }[],
  hits: [] as { object: FakeObject }[],
  debugRenderer: true,
  reset() {
    this.failRenderer = undefined;
    this.debugRenderer = true;
    this.renderers = [];
    this.geometries = [];
    this.materials = [];
    this.textures = [];
    this.textureRequests = [];
    this.gltfParses = [];
    this.hits = [];
  },
};

export class Disposable {
  disposed = 0;
  dispose() {
    this.disposed += 1;
  }
}

export class FakeObject {
  children: FakeObject[] = [];
  userData: Record<string, unknown> = {};
  position = { set: (..._values: number[]) => undefined };
  rotation = { x: 0, y: 0 };
  geometry?: Disposable;
  material?: FakeMaterial | FakeMaterial[];
  add(...nodes: FakeObject[]) {
    this.children.push(...nodes);
  }
  remove(...nodes: FakeObject[]) {
    this.children = this.children.filter((child) => !nodes.includes(child));
  }
  traverse(visit: (node: FakeObject) => void) {
    visit(this);
    for (const child of this.children) child.traverse(visit);
  }
}

export class FakeTexture extends Disposable {
  image = { width: 6144, height: 384 };
  colorSpace = '';
  repeat = { set: (..._values: number[]) => undefined };
  offset = { set: (..._values: number[]) => undefined };
  constructor() {
    super();
    fake.textures.push(this);
  }
}

export class FakeMaterial extends Disposable {
  color = { hex: 0, setHex: (hex: number) => (this.color.hex = hex) };
  map?: FakeTexture;
  constructor(parameters: { color?: number; map?: FakeTexture } = {}) {
    super();
    this.color.hex = parameters.color ?? 0;
    this.map = parameters.map;
    fake.materials.push(this);
  }
}

class FakeGeometry extends Disposable {
  constructor() {
    super();
    fake.geometries.push(this);
  }
}

class FakeLight extends FakeObject {}

export class FakeRenderer extends Disposable {
  renders = 0;
  sizes: number[][] = [];
  outputColorSpace = '';
  capabilities = { isWebGL2: true };
  constructor(public parameters: unknown) {
    super();
    if (fake.failRenderer !== undefined) throw fake.failRenderer;
    fake.renderers.push(this);
  }
  render() {
    this.renders += 1;
  }
  setSize(...size: number[]) {
    this.sizes.push(size);
  }
  getContext() {
    return {
      RENDERER: 1,
      getExtension: () => (fake.debugRenderer ? { UNMASKED_RENDERER_WEBGL: 2 } : null),
      getParameter: (name: number) => (name === 2 ? 'FAKE GPU (unmasked)' : 'FAKE GPU (masked)'),
    };
  }
}

export const fakeThree = {
  REVISION: '187',
  SRGBColorSpace: 'srgb',
  AmbientLight: FakeLight,
  DirectionalLight: class extends FakeLight {},
  BoxGeometry: FakeGeometry,
  ConeGeometry: FakeGeometry,
  PlaneGeometry: FakeGeometry,
  Color: class {},
  Mesh: class extends FakeObject {
    constructor(geometry: Disposable, material: FakeMaterial) {
      super();
      this.geometry = geometry;
      this.material = material;
    }
  },
  MeshStandardMaterial: FakeMaterial,
  Object3D: FakeObject,
  Scene: class extends FakeObject {
    background: unknown = null;
  },
  OrthographicCamera: class extends FakeObject {
    left = 0;
    right = 0;
    top = 0;
    bottom = 0;
    lookAt() {}
    updateProjectionMatrix() {}
  },
  Raycaster: class {
    setFromCamera() {}
    intersectObjects() {
      return fake.hits;
    }
  },
  Texture: FakeTexture,
  TextureLoader: class {
    load(url: string, onLoad: (texture: FakeTexture) => void, _progress: unknown, onError: () => void) {
      fake.textureRequests.push({ url, onLoad, onError });
    }
  },
  Vector2: class {
    set() {}
  },
  WebGLRenderer: FakeRenderer,
};

export const fakeGltfLoader = {
  GLTFLoader: class {
    parse(bytes: ArrayBuffer, _path: string, onLoad: (gltf: { scene: FakeObject }) => void, onError: (error: unknown) => void) {
      fake.gltfParses.push({ bytes, onLoad, onError });
    }
  },
};
