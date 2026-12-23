"use client";
import type { BodyProps } from "../parts";
import { SelectPages } from "./SelectPages";

const Delete = (props: BodyProps) => <SelectPages {...props} mode="delete" />;
export default Delete;
