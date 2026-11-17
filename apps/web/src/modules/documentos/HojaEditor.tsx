import { useEffect, type ReactNode } from 'react';
import { EditorContent, Extension, useEditor, type Editor } from '@tiptap/react';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import TextStyle from '@tiptap/extension-text-style';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  List,
  ListOrdered,
  Minus,
  Redo2,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';
import {
  FUENTES_TEXTO,
  FUENTE_TEXTO_LABEL,
  HUECO_REGEX,
  TAMANOS_TEXTO,
  TAMANO_TEXTO_LABEL,
  type ContenidoDocumento,
  type FuenteTexto,
  type TamanoTexto,
} from '@platinum/shared';
import { cn } from '../../components/ui';

const PX: Record<TamanoTexto, string> = { chico: '12px', normal: '14px', grande: '17.5px' };
const FAMILIA: Record<FuenteTexto, string> = {
  sans: 'Helvetica, Arial, sans-serif',
  serif: '"Times New Roman", Times, serif',
  mono: '"Courier New", Courier, monospace',
};

/** Estilo de texto del documento: tamaño y fuente, solo los que el PDF sabe dibujar. */
const Estilo = TextStyle.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      tamano: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-tamano'),
        renderHTML: (a) =>
          a.tamano ? { 'data-tamano': a.tamano, style: `font-size:${PX[a.tamano as TamanoTexto]}` } : {},
      },
      fuente: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-fuente'),
        renderHTML: (a) =>
          a.fuente
            ? { 'data-fuente': a.fuente, style: `font-family:${FAMILIA[a.fuente as FuenteTexto]}` }
            : {},
      },
    };
  },
});

/** Resalta los huecos por llenar (`[NOMBRE DEL GUARDIA]`) del borrador. Solo es visual: no cambia el contenido. */
const Huecos = Extension.create({
  name: 'huecos',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('huecos'),
        props: {
          decorations(state) {
            const marcas: Decoration[] = [];
            state.doc.descendants((nodo, pos) => {
              if (!nodo.isText || !nodo.text) return;
              const re = new RegExp(HUECO_REGEX.source, 'g');
              for (let m = re.exec(nodo.text); m; m = re.exec(nodo.text)) {
                marcas.push(
                  Decoration.inline(pos + m.index, pos + m.index + m[0].length, { class: 'hueco' }),
                );
              }
            });
            return DecorationSet.create(state.doc, marcas);
          },
        },
      }),
    ];
  },
});

const extensiones = [
  Huecos,
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    codeBlock: false,
    code: false,
    blockquote: false,
    strike: false,
  }),
  Underline,
  Estilo,
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
];

function Boton({
  activo,
  onClick,
  etiqueta,
  disabled,
  children,
}: {
  activo?: boolean;
  onClick: () => void;
  etiqueta: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      title={etiqueta}
      aria-pressed={activo}
      disabled={disabled}
      // mousedown evita que el botón le quite el foco (y la selección) al texto
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        'inline-flex size-9 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-40',
        activo && 'bg-brand-100 text-brand-800',
      )}
    >
      {children}
    </button>
  );
}

const selectCls = 'h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-800';

/** Barra de formato: solo lo que el PDF puede reproducir igual. */
export function BarraFormato({ editor }: { editor: Editor }) {
  const estilo = editor.getAttributes('textStyle') as {
    tamano?: TamanoTexto | null;
    fuente?: FuenteTexto | null;
  };
  const nivel = [1, 2, 3].find((l) => editor.isActive('heading', { level: l }));
  const poner = (attrs: Partial<{ tamano: TamanoTexto | null; fuente: FuenteTexto | null }>) => {
    const nuevo = { ...estilo, ...attrs };
    if (!nuevo.tamano && !nuevo.fuente) editor.chain().focus().unsetMark('textStyle').run();
    else editor.chain().focus().setMark('textStyle', nuevo).run();
  };
  return (
    <div
      className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5"
      role="toolbar"
      aria-label="Formato del texto"
    >
      <select
        aria-label="Estilo de párrafo"
        className={selectCls}
        value={nivel ? String(nivel) : '0'}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (v === 0) editor.chain().focus().setParagraph().run();
          else
            editor
              .chain()
              .focus()
              .setHeading({ level: v as 1 | 2 | 3 })
              .run();
        }}
      >
        <option value="0">Texto</option>
        <option value="1">Título</option>
        <option value="2">Subtítulo</option>
        <option value="3">Encabezado</option>
      </select>
      <select
        aria-label="Fuente"
        className={selectCls}
        value={estilo.fuente ?? 'sans'}
        onChange={(e) =>
          poner({ fuente: e.target.value === 'sans' ? null : (e.target.value as FuenteTexto) })
        }
      >
        {FUENTES_TEXTO.map((f) => (
          <option key={f} value={f}>
            {FUENTE_TEXTO_LABEL[f]}
          </option>
        ))}
      </select>
      <select
        aria-label="Tamaño"
        className={selectCls}
        value={estilo.tamano ?? 'normal'}
        onChange={(e) =>
          poner({ tamano: e.target.value === 'normal' ? null : (e.target.value as TamanoTexto) })
        }
      >
        {TAMANOS_TEXTO.map((t) => (
          <option key={t} value={t}>
            {TAMANO_TEXTO_LABEL[t]}
          </option>
        ))}
      </select>
      <span className="mx-1 h-6 w-px bg-slate-200" />
      <Boton
        etiqueta="Negrita"
        activo={editor.isActive('bold')}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold className="size-4" />
      </Boton>
      <Boton
        etiqueta="Cursiva"
        activo={editor.isActive('italic')}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic className="size-4" />
      </Boton>
      <Boton
        etiqueta="Subrayado"
        activo={editor.isActive('underline')}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <UnderlineIcon className="size-4" />
      </Boton>
      <span className="mx-1 h-6 w-px bg-slate-200" />
      <Boton
        etiqueta="Alinear a la izquierda"
        activo={editor.isActive({ textAlign: 'left' })}
        onClick={() => editor.chain().focus().setTextAlign('left').run()}
      >
        <AlignLeft className="size-4" />
      </Boton>
      <Boton
        etiqueta="Centrar"
        activo={editor.isActive({ textAlign: 'center' })}
        onClick={() => editor.chain().focus().setTextAlign('center').run()}
      >
        <AlignCenter className="size-4" />
      </Boton>
      <Boton
        etiqueta="Alinear a la derecha"
        activo={editor.isActive({ textAlign: 'right' })}
        onClick={() => editor.chain().focus().setTextAlign('right').run()}
      >
        <AlignRight className="size-4" />
      </Boton>
      <Boton
        etiqueta="Justificar"
        activo={editor.isActive({ textAlign: 'justify' })}
        onClick={() => editor.chain().focus().setTextAlign('justify').run()}
      >
        <AlignJustify className="size-4" />
      </Boton>
      <span className="mx-1 h-6 w-px bg-slate-200" />
      <Boton
        etiqueta="Lista con viñetas"
        activo={editor.isActive('bulletList')}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List className="size-4" />
      </Boton>
      <Boton
        etiqueta="Lista numerada"
        activo={editor.isActive('orderedList')}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="size-4" />
      </Boton>
      <Boton etiqueta="Línea separadora" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
        <Minus className="size-4" />
      </Boton>
      <span className="mx-1 h-6 w-px bg-slate-200" />
      <Boton
        etiqueta="Deshacer"
        disabled={!editor.can().undo()}
        onClick={() => editor.chain().focus().undo().run()}
      >
        <Undo2 className="size-4" />
      </Boton>
      <Boton
        etiqueta="Rehacer"
        disabled={!editor.can().redo()}
        onClick={() => editor.chain().focus().redo().run()}
      >
        <Redo2 className="size-4" />
      </Boton>
    </div>
  );
}

/** Texto editable de la hoja. `onChange` recibe el contenido en la estructura que guarda el servidor. */
export function useHojaEditor(
  contenido: ContenidoDocumento,
  editable: boolean,
  onChange: (c: ContenidoDocumento) => void,
) {
  const editor = useEditor({
    extensions: extensiones,
    content: contenido,
    editable,
    editorProps: {
      attributes: {
        class: 'hoja-texto min-h-[420px] outline-none',
        'aria-label': 'Texto del documento',
        spellcheck: 'true',
        lang: 'es',
      },
    },
    onUpdate: ({ editor: e }) => onChange(e.getJSON() as ContenidoDocumento),
  });
  useEffect(() => {
    editor?.setEditable(editable);
  }, [editor, editable]);
  return editor;
}

export { EditorContent };
