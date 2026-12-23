"use client";
import type { BodyProps } from "../parts";
import { SelectPages } from "./SelectPages";

const Extract = (props: BodyProps) => <SelectPages {...props} mode="extract" />;
export default Extract;
