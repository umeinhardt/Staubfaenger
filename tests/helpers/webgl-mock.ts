/**
 * Comprehensive WebGL mock for Three.js compatibility
 * This mock provides all the WebGL methods that Three.js requires
 */

export function createWebGLMock(): WebGLRenderingContext {
  const mock = {
    // Canvas reference
    canvas: null as any,
    drawingBufferWidth: 800,
    drawingBufferHeight: 600,
    drawingBufferColorSpace: 'srgb',

    // WebGL constants
    DEPTH_BUFFER_BIT: 0x00000100,
    STENCIL_BUFFER_BIT: 0x00000400,
    COLOR_BUFFER_BIT: 0x00004000,
    POINTS: 0x0000,
    LINES: 0x0001,
    LINE_LOOP: 0x0002,
    LINE_STRIP: 0x0003,
    TRIANGLES: 0x0004,
    TRIANGLE_STRIP: 0x0005,
    TRIANGLE_FAN: 0x0006,
    ZERO: 0,
    ONE: 1,
    SRC_COLOR: 0x0300,
    ONE_MINUS_SRC_COLOR: 0x0301,
    SRC_ALPHA: 0x0302,
    ONE_MINUS_SRC_ALPHA: 0x0303,
    DST_ALPHA: 0x0304,
    ONE_MINUS_DST_ALPHA: 0x0305,
    DST_COLOR: 0x0306,
    ONE_MINUS_DST_COLOR: 0x0307,
    SRC_ALPHA_SATURATE: 0x0308,
    FUNC_ADD: 0x8006,
    BLEND_EQUATION: 0x8009,
    BLEND_EQUATION_RGB: 0x8009,
    BLEND_EQUATION_ALPHA: 0x883D,
    FUNC_SUBTRACT: 0x800A,
    FUNC_REVERSE_SUBTRACT: 0x800B,
    BLEND_DST_RGB: 0x80C8,
    BLEND_SRC_RGB: 0x80C9,
    BLEND_DST_ALPHA: 0x80CA,
    BLEND_SRC_ALPHA: 0x80CB,
    CONSTANT_COLOR: 0x8001,
    ONE_MINUS_CONSTANT_COLOR: 0x8002,
    CONSTANT_ALPHA: 0x8003,
    ONE_MINUS_CONSTANT_ALPHA: 0x8004,
    BLEND_COLOR: 0x8005,
    ARRAY_BUFFER: 0x8892,
    ELEMENT_ARRAY_BUFFER: 0x8893,
    ARRAY_BUFFER_BINDING: 0x8894,
    ELEMENT_ARRAY_BUFFER_BINDING: 0x8895,
    STREAM_DRAW: 0x88E0,
    STATIC_DRAW: 0x88E4,
    DYNAMIC_DRAW: 0x88E8,
    BUFFER_SIZE: 0x8764,
    BUFFER_USAGE: 0x8765,
    CURRENT_VERTEX_ATTRIB: 0x8626,
    FRONT: 0x0404,
    BACK: 0x0405,
    FRONT_AND_BACK: 0x0408,
    TEXTURE_2D: 0x0DE1,
    CULL_FACE: 0x0B44,
    BLEND: 0x0BE2,
    DITHER: 0x0BD0,
    STENCIL_TEST: 0x0B90,
    DEPTH_TEST: 0x0B71,
    SCISSOR_TEST: 0x0C11,
    POLYGON_OFFSET_FILL: 0x8037,
    SAMPLE_ALPHA_TO_COVERAGE: 0x809E,
    SAMPLE_COVERAGE: 0x80A0,
    NO_ERROR: 0,
    INVALID_ENUM: 0x0500,
    INVALID_VALUE: 0x0501,
    INVALID_OPERATION: 0x0502,
    OUT_OF_MEMORY: 0x0505,
    CW: 0x0900,
    CCW: 0x0901,
    LINE_WIDTH: 0x0B21,
    ALIASED_POINT_SIZE_RANGE: 0x846D,
    ALIASED_LINE_WIDTH_RANGE: 0x846E,
    CULL_FACE_MODE: 0x0B45,
    FRONT_FACE: 0x0B46,
    DEPTH_RANGE: 0x0B70,
    DEPTH_WRITEMASK: 0x0B72,
    DEPTH_CLEAR_VALUE: 0x0B73,
    DEPTH_FUNC: 0x0B74,
    STENCIL_CLEAR_VALUE: 0x0B91,
    STENCIL_FUNC: 0x0B92,
    STENCIL_FAIL: 0x0B94,
    STENCIL_PASS_DEPTH_FAIL: 0x0B95,
    STENCIL_PASS_DEPTH_PASS: 0x0B96,
    STENCIL_REF: 0x0B97,
    STENCIL_VALUE_MASK: 0x0B93,
    STENCIL_WRITEMASK: 0x0B98,
    STENCIL_BACK_FUNC: 0x8800,
    STENCIL_BACK_FAIL: 0x8801,
    STENCIL_BACK_PASS_DEPTH_FAIL: 0x8802,
    STENCIL_BACK_PASS_DEPTH_PASS: 0x8803,
    STENCIL_BACK_REF: 0x8CA3,
    STENCIL_BACK_VALUE_MASK: 0x8CA4,
    STENCIL_BACK_WRITEMASK: 0x8CA5,
    VIEWPORT: 0x0BA2,
    SCISSOR_BOX: 0x0C10,
    COLOR_CLEAR_VALUE: 0x0C22,
    COLOR_WRITEMASK: 0x0C23,
    UNPACK_ALIGNMENT: 0x0CF5,
    PACK_ALIGNMENT: 0x0D05,
    MAX_TEXTURE_SIZE: 0x0D33,
    MAX_VIEWPORT_DIMS: 0x0D3A,
    SUBPIXEL_BITS: 0x0D50,
    RED_BITS: 0x0D52,
    GREEN_BITS: 0x0D53,
    BLUE_BITS: 0x0D54,
    ALPHA_BITS: 0x0D55,
    DEPTH_BITS: 0x0D56,
    STENCIL_BITS: 0x0D57,
    POLYGON_OFFSET_UNITS: 0x2A00,
    POLYGON_OFFSET_FACTOR: 0x8038,
    TEXTURE_BINDING_2D: 0x8069,
    SAMPLE_BUFFERS: 0x80A8,
    SAMPLES: 0x80A9,
    SAMPLE_COVERAGE_VALUE: 0x80AA,
    SAMPLE_COVERAGE_INVERT: 0x80AB,
    COMPRESSED_TEXTURE_FORMATS: 0x86A3,
    DONT_CARE: 0x1100,
    FASTEST: 0x1101,
    NICEST: 0x1102,
    GENERATE_MIPMAP_HINT: 0x8192,
    BYTE: 0x1400,
    UNSIGNED_BYTE: 0x1401,
    SHORT: 0x1402,
    UNSIGNED_SHORT: 0x1403,
    INT: 0x1404,
    UNSIGNED_INT: 0x1405,
    FLOAT: 0x1406,
    DEPTH_COMPONENT: 0x1902,
    ALPHA: 0x1906,
    RGB: 0x1907,
    RGBA: 0x1908,
    LUMINANCE: 0x1909,
    LUMINANCE_ALPHA: 0x190A,
    UNSIGNED_SHORT_4_4_4_4: 0x8033,
    UNSIGNED_SHORT_5_5_5_1: 0x8034,
    UNSIGNED_SHORT_5_6_5: 0x8363,
    FRAGMENT_SHADER: 0x8B30,
    VERTEX_SHADER: 0x8B31,
    MAX_VERTEX_ATTRIBS: 0x8869,
    MAX_VERTEX_UNIFORM_VECTORS: 0x8DFB,
    MAX_VARYING_VECTORS: 0x8DFC,
    MAX_COMBINED_TEXTURE_IMAGE_UNITS: 0x8B4D,
    MAX_VERTEX_TEXTURE_IMAGE_UNITS: 0x8B4C,
    MAX_TEXTURE_IMAGE_UNITS: 0x8872,
    MAX_FRAGMENT_UNIFORM_VECTORS: 0x8DFD,
    SHADER_TYPE: 0x8B4F,
    DELETE_STATUS: 0x8B80,
    LINK_STATUS: 0x8B82,
    VALIDATE_STATUS: 0x8B83,
    ATTACHED_SHADERS: 0x8B85,
    ACTIVE_UNIFORMS: 0x8B86,
    ACTIVE_ATTRIBUTES: 0x8B89,
    SHADING_LANGUAGE_VERSION: 0x8B8C,
    CURRENT_PROGRAM: 0x8B8D,
    NEVER: 0x0200,
    LESS: 0x0201,
    EQUAL: 0x0202,
    LEQUAL: 0x0203,
    GREATER: 0x0204,
    NOTEQUAL: 0x0205,
    GEQUAL: 0x0206,
    ALWAYS: 0x0207,
    KEEP: 0x1E00,
    REPLACE: 0x1E01,
    INCR: 0x1E02,
    DECR: 0x1E03,
    INVERT: 0x150A,
    INCR_WRAP: 0x8507,
    DECR_WRAP: 0x8508,
    VENDOR: 0x1F00,
    RENDERER: 0x1F01,
    VERSION: 0x1F02,
    NEAREST: 0x2600,
    LINEAR: 0x2601,
    NEAREST_MIPMAP_NEAREST: 0x2700,
    LINEAR_MIPMAP_NEAREST: 0x2701,
    NEAREST_MIPMAP_LINEAR: 0x2702,
    LINEAR_MIPMAP_LINEAR: 0x2703,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    TEXTURE: 0x1702,
    TEXTURE_CUBE_MAP: 0x8513,
    TEXTURE_BINDING_CUBE_MAP: 0x8514,
    TEXTURE_CUBE_MAP_POSITIVE_X: 0x8515,
    TEXTURE_CUBE_MAP_NEGATIVE_X: 0x8516,
    TEXTURE_CUBE_MAP_POSITIVE_Y: 0x8517,
    TEXTURE_CUBE_MAP_NEGATIVE_Y: 0x8518,
    TEXTURE_CUBE_MAP_POSITIVE_Z: 0x8519,
    TEXTURE_CUBE_MAP_NEGATIVE_Z: 0x851A,
    MAX_CUBE_MAP_TEXTURE_SIZE: 0x851C,
    TEXTURE0: 0x84C0,
    TEXTURE1: 0x84C1,
    TEXTURE2: 0x84C2,
    TEXTURE3: 0x84C3,
    TEXTURE4: 0x84C4,
    TEXTURE5: 0x84C5,
    TEXTURE6: 0x84C6,
    TEXTURE7: 0x84C7,
    TEXTURE8: 0x84C8,
    TEXTURE9: 0x84C9,
    TEXTURE10: 0x84CA,
    TEXTURE11: 0x84CB,
    TEXTURE12: 0x84CC,
    TEXTURE13: 0x84CD,
    TEXTURE14: 0x84CE,
    TEXTURE15: 0x84CF,
    TEXTURE16: 0x84D0,
    TEXTURE17: 0x84D1,
    TEXTURE18: 0x84D2,
    TEXTURE19: 0x84D3,
    TEXTURE20: 0x84D4,
    TEXTURE21: 0x84D5,
    TEXTURE22: 0x84D6,
    TEXTURE23: 0x84D7,
    TEXTURE24: 0x84D8,
    TEXTURE25: 0x84D9,
    TEXTURE26: 0x84DA,
    TEXTURE27: 0x84DB,
    TEXTURE28: 0x84DC,
    TEXTURE29: 0x84DD,
    TEXTURE30: 0x84DE,
    TEXTURE31: 0x84DF,
    ACTIVE_TEXTURE: 0x84E0,
    REPEAT: 0x2901,
    CLAMP_TO_EDGE: 0x812F,
    MIRRORED_REPEAT: 0x8370,
    FLOAT_VEC2: 0x8B50,
    FLOAT_VEC3: 0x8B51,
    FLOAT_VEC4: 0x8B52,
    INT_VEC2: 0x8B53,
    INT_VEC3: 0x8B54,
    INT_VEC4: 0x8B55,
    BOOL: 0x8B56,
    BOOL_VEC2: 0x8B57,
    BOOL_VEC3: 0x8B58,
    BOOL_VEC4: 0x8B59,
    FLOAT_MAT2: 0x8B5A,
    FLOAT_MAT3: 0x8B5B,
    FLOAT_MAT4: 0x8B5C,
    SAMPLER_2D: 0x8B5E,
    SAMPLER_CUBE: 0x8B60,
    VERTEX_ATTRIB_ARRAY_ENABLED: 0x8622,
    VERTEX_ATTRIB_ARRAY_SIZE: 0x8623,
    VERTEX_ATTRIB_ARRAY_STRIDE: 0x8624,
    VERTEX_ATTRIB_ARRAY_TYPE: 0x8625,
    VERTEX_ATTRIB_ARRAY_NORMALIZED: 0x886A,
    VERTEX_ATTRIB_ARRAY_POINTER: 0x8645,
    VERTEX_ATTRIB_ARRAY_BUFFER_BINDING: 0x889F,
    IMPLEMENTATION_COLOR_READ_TYPE: 0x8B9A,
    IMPLEMENTATION_COLOR_READ_FORMAT: 0x8B9B,
    COMPILE_STATUS: 0x8B81,
    LOW_FLOAT: 0x8DF0,
    MEDIUM_FLOAT: 0x8DF1,
    HIGH_FLOAT: 0x8DF2,
    LOW_INT: 0x8DF3,
    MEDIUM_INT: 0x8DF4,
    HIGH_INT: 0x8DF5,
    FRAMEBUFFER: 0x8D40,
    RENDERBUFFER: 0x8D41,
    RGBA4: 0x8056,
    RGB5_A1: 0x8057,
    RGB565: 0x8D62,
    DEPTH_COMPONENT16: 0x81A5,
    STENCIL_INDEX8: 0x8D48,
    DEPTH_STENCIL: 0x84F9,
    RENDERBUFFER_WIDTH: 0x8D42,
    RENDERBUFFER_HEIGHT: 0x8D43,
    RENDERBUFFER_INTERNAL_FORMAT: 0x8D44,
    RENDERBUFFER_RED_SIZE: 0x8D50,
    RENDERBUFFER_GREEN_SIZE: 0x8D51,
    RENDERBUFFER_BLUE_SIZE: 0x8D52,
    RENDERBUFFER_ALPHA_SIZE: 0x8D53,
    RENDERBUFFER_DEPTH_SIZE: 0x8D54,
    RENDERBUFFER_STENCIL_SIZE: 0x8D55,
    FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE: 0x8CD0,
    FRAMEBUFFER_ATTACHMENT_OBJECT_NAME: 0x8CD1,
    FRAMEBUFFER_ATTACHMENT_TEXTURE_LEVEL: 0x8CD2,
    FRAMEBUFFER_ATTACHMENT_TEXTURE_CUBE_MAP_FACE: 0x8CD3,
    COLOR_ATTACHMENT0: 0x8CE0,
    DEPTH_ATTACHMENT: 0x8D00,
    STENCIL_ATTACHMENT: 0x8D20,
    DEPTH_STENCIL_ATTACHMENT: 0x821A,
    NONE: 0,
    FRAMEBUFFER_COMPLETE: 0x8CD5,
    FRAMEBUFFER_INCOMPLETE_ATTACHMENT: 0x8CD6,
    FRAMEBUFFER_INCOMPLETE_MISSING_ATTACHMENT: 0x8CD7,
    FRAMEBUFFER_INCOMPLETE_DIMENSIONS: 0x8CD9,
    FRAMEBUFFER_UNSUPPORTED: 0x8CDD,
    FRAMEBUFFER_BINDING: 0x8CA6,
    RENDERBUFFER_BINDING: 0x8CA7,
    MAX_RENDERBUFFER_SIZE: 0x84E8,
    INVALID_FRAMEBUFFER_OPERATION: 0x0506,
    UNPACK_FLIP_Y_WEBGL: 0x9240,
    UNPACK_PREMULTIPLY_ALPHA_WEBGL: 0x9241,
    CONTEXT_LOST_WEBGL: 0x9242,
    UNPACK_COLORSPACE_CONVERSION_WEBGL: 0x9243,
    BROWSER_DEFAULT_WEBGL: 0x9244,

    // WebGL methods
    getContextAttributes: () => ({
      alpha: true,
      depth: true,
      stencil: false,
      antialias: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
      desynchronized: false
    }),
    isContextLost: () => false,
    getSupportedExtensions: () => [
      'ANGLE_instanced_arrays',
      'EXT_blend_minmax',
      'EXT_color_buffer_half_float',
      'EXT_disjoint_timer_query',
      'EXT_float_blend',
      'EXT_frag_depth',
      'EXT_shader_texture_lod',
      'EXT_texture_compression_bptc',
      'EXT_texture_compression_rgtc',
      'EXT_texture_filter_anisotropic',
      'WEBGL_color_buffer_float',
      'WEBGL_compressed_texture_s3tc',
      'WEBGL_compressed_texture_s3tc_srgb',
      'WEBGL_debug_renderer_info',
      'WEBGL_debug_shaders',
      'WEBGL_depth_texture',
      'WEBGL_draw_buffers',
      'WEBGL_lose_context',
      'OES_element_index_uint',
      'OES_fbo_render_mipmap',
      'OES_standard_derivatives',
      'OES_texture_float',
      'OES_texture_float_linear',
      'OES_texture_half_float',
      'OES_texture_half_float_linear',
      'OES_vertex_array_object',
      'WEBGL_multi_draw'
    ],
    getExtension: (name: string) => {
      // Return mock extension objects
      if (name === 'ANGLE_instanced_arrays') {
        return {
          drawArraysInstancedANGLE: () => {},
          drawElementsInstancedANGLE: () => {},
          vertexAttribDivisorANGLE: () => {}
        };
      }
      if (name === 'WEBGL_draw_buffers') {
        return {
          drawBuffersWEBGL: () => {}
        };
      }
      if (name === 'OES_vertex_array_object') {
        return {
          createVertexArrayOES: () => ({}),
          deleteVertexArrayOES: () => {},
          isVertexArrayOES: () => false,
          bindVertexArrayOES: () => {}
        };
      }
      if (name === 'WEBGL_depth_texture') {
        return {};
      }
      if (name === 'EXT_texture_filter_anisotropic') {
        return {
          MAX_TEXTURE_MAX_ANISOTROPY_EXT: 0x84FF,
          TEXTURE_MAX_ANISOTROPY_EXT: 0x84FE
        };
      }
      if (name === 'WEBGL_compressed_texture_s3tc') {
        return {};
      }
      if (name === 'WEBGL_compressed_texture_pvrtc') {
        return {};
      }
      if (name === 'WEBGL_compressed_texture_etc1') {
        return {};
      }
      return null;
    },
    activeTexture: () => {},
    attachShader: () => {},
    bindAttribLocation: () => {},
    bindBuffer: () => {},
    bindFramebuffer: () => {},
    bindRenderbuffer: () => {},
    bindTexture: () => {},
    blendColor: () => {},
    blendEquation: () => {},
    blendEquationSeparate: () => {},
    blendFunc: () => {},
    blendFuncSeparate: () => {},
    bufferData: () => {},
    bufferSubData: () => {},
    checkFramebufferStatus: () => mock.FRAMEBUFFER_COMPLETE,
    clear: () => {},
    clearColor: () => {},
    clearDepth: () => {},
    clearStencil: () => {},
    colorMask: () => {},
    compileShader: () => {},
    compressedTexImage2D: () => {},
    compressedTexSubImage2D: () => {},
    copyTexImage2D: () => {},
    copyTexSubImage2D: () => {},
    createBuffer: () => ({}),
    createFramebuffer: () => ({}),
    createProgram: () => ({}),
    createRenderbuffer: () => ({}),
    createShader: () => ({}),
    createTexture: () => ({}),
    cullFace: () => {},
    deleteBuffer: () => {},
    deleteFramebuffer: () => {},
    deleteProgram: () => {},
    deleteRenderbuffer: () => {},
    deleteShader: () => {},
    deleteTexture: () => {},
    depthFunc: () => {},
    depthMask: () => {},
    depthRange: () => {},
    detachShader: () => {},
    disable: () => {},
    disableVertexAttribArray: () => {},
    drawArrays: () => {},
    drawElements: () => {},
    enable: () => {},
    enableVertexAttribArray: () => {},
    finish: () => {},
    flush: () => {},
    framebufferRenderbuffer: () => {},
    framebufferTexture2D: () => {},
    frontFace: () => {},
    generateMipmap: () => {},
    getActiveAttrib: () => ({ size: 1, type: mock.FLOAT, name: 'attr' }),
    getActiveUniform: () => ({ size: 1, type: mock.FLOAT, name: 'uniform' }),
    getAttachedShaders: () => [],
    getAttribLocation: () => 0,
    getBufferParameter: () => 0,
    getParameter: (pname: number) => {
      if (pname === mock.VERSION) return 'WebGL 1.0';
      if (pname === mock.SHADING_LANGUAGE_VERSION) return 'WebGL GLSL ES 1.0';
      if (pname === mock.VENDOR) return 'Kiro Test';
      if (pname === mock.RENDERER) return 'Kiro Test Renderer';
      if (pname === mock.MAX_TEXTURE_SIZE) return 16384;
      if (pname === mock.MAX_CUBE_MAP_TEXTURE_SIZE) return 16384;
      if (pname === mock.MAX_TEXTURE_IMAGE_UNITS) return 16;
      if (pname === mock.MAX_VERTEX_TEXTURE_IMAGE_UNITS) return 16;
      if (pname === mock.MAX_COMBINED_TEXTURE_IMAGE_UNITS) return 32;
      if (pname === mock.MAX_VERTEX_ATTRIBS) return 16;
      if (pname === mock.MAX_VERTEX_UNIFORM_VECTORS) return 1024;
      if (pname === mock.MAX_VARYING_VECTORS) return 30;
      if (pname === mock.MAX_FRAGMENT_UNIFORM_VECTORS) return 1024;
      if (pname === mock.MAX_RENDERBUFFER_SIZE) return 16384;
      if (pname === mock.MAX_VIEWPORT_DIMS) return new Int32Array([16384, 16384]);
      if (pname === mock.ALIASED_LINE_WIDTH_RANGE) return new Float32Array([1, 1]);
      if (pname === mock.ALIASED_POINT_SIZE_RANGE) return new Float32Array([1, 1024]);
      if (pname === mock.COLOR_CLEAR_VALUE) return new Float32Array([0, 0, 0, 0]);
      if (pname === mock.DEPTH_CLEAR_VALUE) return 1;
      if (pname === mock.STENCIL_CLEAR_VALUE) return 0;
      if (pname === mock.COLOR_WRITEMASK) return [true, true, true, true];
      if (pname === mock.DEPTH_WRITEMASK) return true;
      if (pname === mock.STENCIL_WRITEMASK) return 0xFFFFFFFF;
      if (pname === mock.VIEWPORT) return new Int32Array([0, 0, 800, 600]);
      if (pname === mock.SCISSOR_BOX) return new Int32Array([0, 0, 800, 600]);
      if (pname === mock.DEPTH_RANGE) return new Float32Array([0, 1]);
      if (pname === mock.BLEND) return false;
      if (pname === mock.CULL_FACE) return false;
      if (pname === mock.DEPTH_TEST) return false;
      if (pname === mock.DITHER) return true;
      if (pname === mock.POLYGON_OFFSET_FILL) return false;
      if (pname === mock.SAMPLE_COVERAGE_INVERT) return false;
      if (pname === mock.SCISSOR_TEST) return false;
      if (pname === mock.STENCIL_TEST) return false;
      if (pname === mock.UNPACK_ALIGNMENT) return 4;
      if (pname === mock.PACK_ALIGNMENT) return 4;
      return null;
    },
    getError: () => mock.NO_ERROR,
    getFramebufferAttachmentParameter: () => 0,
    getProgramParameter: (program: any, pname: number) => {
      if (pname === mock.LINK_STATUS) return true;
      if (pname === mock.VALIDATE_STATUS) return true;
      if (pname === mock.DELETE_STATUS) return false;
      if (pname === mock.ATTACHED_SHADERS) return 2;
      if (pname === mock.ACTIVE_ATTRIBUTES) return 0;
      if (pname === mock.ACTIVE_UNIFORMS) return 0;
      return null;
    },
    getProgramInfoLog: () => '',
    getRenderbufferParameter: () => 0,
    getShaderParameter: (shader: any, pname: number) => {
      if (pname === mock.COMPILE_STATUS) return true;
      if (pname === mock.DELETE_STATUS) return false;
      if (pname === mock.SHADER_TYPE) return mock.VERTEX_SHADER;
      return null;
    },
    getShaderPrecisionFormat: (shaderType: number, precisionType: number) => ({
      rangeMin: 127,
      rangeMax: 127,
      precision: 23
    }),
    getShaderInfoLog: () => '',
    getShaderSource: () => '',
    getTexParameter: () => 0,
    getUniform: () => null,
    getUniformLocation: () => ({}),
    getVertexAttrib: () => 0,
    getVertexAttribOffset: () => 0,
    hint: () => {},
    isBuffer: () => false,
    isEnabled: () => false,
    isFramebuffer: () => false,
    isProgram: () => false,
    isRenderbuffer: () => false,
    isShader: () => false,
    isTexture: () => false,
    lineWidth: () => {},
    linkProgram: () => {},
    pixelStorei: () => {},
    polygonOffset: () => {},
    readPixels: () => {},
    renderbufferStorage: () => {},
    sampleCoverage: () => {},
    scissor: () => {},
    shaderSource: () => {},
    stencilFunc: () => {},
    stencilFuncSeparate: () => {},
    stencilMask: () => {},
    stencilMaskSeparate: () => {},
    stencilOp: () => {},
    stencilOpSeparate: () => {},
    texImage2D: () => {},
    texImage3D: () => {},
    texParameterf: () => {},
    texParameteri: () => {},
    texSubImage2D: () => {},
    texSubImage3D: () => {},
    uniform1f: () => {},
    uniform1fv: () => {},
    uniform1i: () => {},
    uniform1iv: () => {},
    uniform2f: () => {},
    uniform2fv: () => {},
    uniform2i: () => {},
    uniform2iv: () => {},
    uniform3f: () => {},
    uniform3fv: () => {},
    uniform3i: () => {},
    uniform3iv: () => {},
    uniform4f: () => {},
    uniform4fv: () => {},
    uniform4i: () => {},
    uniform4iv: () => {},
    uniformMatrix2fv: () => {},
    uniformMatrix3fv: () => {},
    uniformMatrix4fv: () => {},
    useProgram: () => {},
    validateProgram: () => {},
    vertexAttrib1f: () => {},
    vertexAttrib1fv: () => {},
    vertexAttrib2f: () => {},
    vertexAttrib2fv: () => {},
    vertexAttrib3f: () => {},
    vertexAttrib3fv: () => {},
    vertexAttrib4f: () => {},
    vertexAttrib4fv: () => {},
    vertexAttribPointer: () => {},
    viewport: () => {},
    // WebGL2
    createVertexArray: () => ({}),
    bindVertexArray: () => {},
    deleteVertexArray: () => {},
    isVertexArray: () => true,
    vertexAttribDivisor: () => {},
    drawArraysInstanced: () => {},
    drawElementsInstanced: () => {},
    drawBuffers: () => {},
    texStorage2D: () => {},
    texStorage3D: () => {},
    blitFramebuffer: () => {},
    renderbufferStorageMultisample: () => {},
    getUniformBlockIndex: () => 0,
    uniformBlockBinding: () => {},
    bindBufferBase: () => {},
    bindBufferRange: () => {},
    createTransformFeedback: () => ({}),
    createQuery: () => ({}),
    createSampler: () => ({}),
    getFragDataLocation: () => 0,
    clearBufferfv: () => {},
    clearBufferiv: () => {},
    clearBufferuiv: () => {},
    clearBufferfi: () => {},
    readBuffer: () => {}
  };

  return mock as any;
}

/**
 * Makes `canvas.getContext('webgl' | 'webgl2')` return the shared WebGL mock.
 * Other context types return null, as in a browser without 2D support in jsdom.
 */
export function installWebGLMock(canvas: HTMLCanvasElement): WebGLRenderingContext {
  const mock = createWebGLMock() as any;
  mock.canvas = canvas;
  canvas.getContext = ((contextType: string) =>
    contextType === 'webgl' || contextType === 'webgl2' || contextType === 'experimental-webgl'
      ? mock
      : null) as any;
  return mock;
}

/**
 * Minimal Worker stand-in for jsdom, which has no Worker. It never answers,
 * so code paths that wait for worker replies must not be exercised with it.
 */
export class FakeWorker {
  onmessage: ((e: unknown) => void) | null = null;
  constructor(_url?: unknown, _options?: unknown) {}
  postMessage(_message?: unknown, _transfer?: unknown): void {}
  addEventListener(): void {}
  removeEventListener(): void {}
  terminate(): void {}
}
