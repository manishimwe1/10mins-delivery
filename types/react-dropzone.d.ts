declare module "react-dropzone" {
  export type FileRejection = { file: File; errors: Array<{ code: string; message: string }> };
  export type DropzoneOptions = {
    accept?: Record<string, string[]>;
    maxSize?: number;
    multiple?: boolean;
    onDrop?: (acceptedFiles: File[], fileRejections: FileRejection[]) => void;
  };
  export function useDropzone(options?: DropzoneOptions): {
    getRootProps: () => Record<string, unknown>;
    getInputProps: () => Record<string, unknown>;
    isDragActive: boolean;
  };
}
